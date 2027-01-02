// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const { rpc, signIn, startSession, rows } = vi.hoisted(() => ({
  rpc: vi.fn(), signIn: vi.fn(), startSession: vi.fn(), rows: { now: null as unknown },
}));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set: () => {} }) }));
vi.mock("@/lib/server/member", () => ({ startSession, hash: (x: string) => x, newSecret: () => "secret" }));
vi.mock("@/lib/server/supabase", async (original) => {
  // Every step of a question gives the same question, and waiting for it gives the row
  const question: unknown = new Proxy(() => {}, {
    get: (_, step) => (step === "then" ? (done: (answer: unknown) => void) => done({ data: rows.now, error: null }) : () => question),
  });
  return {
    ...(await original<typeof import("@/lib/server/supabase")>()),
    setting: () => "http://localhost",
    adminClient: () => ({ rpc, from: () => question }),
    publicClient: () => ({ auth: { signInWithPassword: signIn, signOut: async () => {} } }),
  };
});
import { logIn } from "@/app/account-actions";

const WAIT = "ลองผิดหลายครั้งเกินไป รอ 15 นาทีแล้วลองใหม่";
const send = (username = " Mind_01 ") => {
  const form = new FormData();
  form.set("username", username);
  form.set("password", "a-password");
  return logIn(form);
};
const asked = () => rpc.mock.calls.map(([name]) => name);
let allowed = true;

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  allowed = true;
  rows.now = { id: "row", email: "mind@example.com" };
  rpc.mockImplementation(async (name) => ({ data: name === "take_login_try" ? allowed : null, error: null }));
  signIn.mockResolvedValue({ data: { user: { id: "me" } }, error: null });
});

describe("AC-LG-004-5: waiting after too many wrong passwords", () => {
  it("a right password starts the count again", async () => {
    expect(await send()).toEqual({ next: "/", fresh: true });
    expect(rpc).toHaveBeenNthCalledWith(1, "take_login_try", { p_username: "mind_01", p_tries: 10, p_minutes: 15 });
    expect(asked()).toEqual(["take_login_try", "forget_login_tries"]);
  });

  it("a wrong password and an unknown username count the same", async () => {
    signIn.mockResolvedValue({ data: {}, error: { code: "invalid_credentials" } });
    const wrong = await send();
    const first = asked();
    rpc.mockClear();
    rows.now = null;
    expect(await send()).toEqual(wrong);
    expect(asked()).toEqual(first);
    expect(first).toEqual(["take_login_try"]);
  });

  it("while waiting nobody looks at the password, and a right one does not help", async () => {
    allowed = false;
    expect(await send()).toEqual({ message: WAIT });
    rows.now = null;
    expect(await send()).toEqual({ message: WAIT });
    expect(signIn).not.toHaveBeenCalled();
    expect(startSession).not.toHaveBeenCalled();
  });

  it("when Supabase is broken it does not count", async () => {
    signIn.mockResolvedValue({ data: {}, error: { code: "over_request_rate_limit", message: "busy" } });
    expect(await send()).toEqual({ message: "เข้าสู่ระบบไม่สำเร็จ ลองอีกครั้ง" });
    expect(asked()).toEqual(["take_login_try", "return_login_try"]);
  });

  it("when counting is broken nobody gets in", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "down" } });
    expect(await send()).toEqual({ message: "เข้าสู่ระบบไม่สำเร็จ ลองอีกครั้ง" });
    expect(signIn).not.toHaveBeenCalled();
  });

  it("the right password of an account without a confirmed email is not a wrong one", async () => {
    signIn.mockResolvedValue({ data: {}, error: { code: "email_not_confirmed" } });
    expect(await send()).toEqual({ next: "/verify" });
    expect(asked()).toEqual(["take_login_try", "forget_login_tries"]);
  });
});
