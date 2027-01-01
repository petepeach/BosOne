// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const { rpc, endSession, getMember, dropCookie } = vi.hoisted(() => ({
  rpc: vi.fn(), endSession: vi.fn(), getMember: vi.fn(), dropCookie: vi.fn(),
}));
vi.mock("@/lib/server/member", () => ({ endSession, getMember }));
vi.mock("next/headers", () => ({ cookies: async () => ({ delete: dropCookie }) }));
vi.mock("@/lib/server/supabase", async (original) => ({
  ...(await original<typeof import("@/lib/server/supabase")>()),
  adminClient: () => ({ rpc }),
}));
import { POST as deleteAccount } from "@/app/delete-account/route";
import { POST as logOut } from "@/app/logout/route";

const SITE = { host: "bos.example", origin: "https://bos.example" };
const ask = (headers: Record<string, string>, word = "ลบบัญชี") => {
  const body = new FormData();
  body.set("confirm", word);
  return new Request("http://localhost:3000/x", { method: "POST", headers, body });
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  getMember.mockResolvedValue({ id: "me" });
  rpc.mockResolvedValue({ data: "deleted", error: null });
});

describe("orders from other sites", () => {
  const others: [string, Record<string, string>][] = [
    ["another site", { ...SITE, origin: "https://evil.example" }],
    ["another part of the same domain", { ...SITE, origin: "https://x.bos.example" }],
    ["another port", { ...SITE, origin: "https://bos.example:8080" }],
    ["a page that hides its address", { ...SITE, origin: "null" }],
    ["nobody in particular", { host: "bos.example" }],
  ];
  it.each(others)("refuses %s", async (_, headers) => {
    for (const post of [logOut, deleteAccount]) {
      const answer = await post(ask(headers));
      expect(answer.status).toBe(403);
      expect(answer.headers.get("set-cookie")).toBeNull();
    }
    expect(endSession).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
    expect(dropCookie).not.toHaveBeenCalled();
  });

  it("obeys our own pages, also behind a proxy", async () => {
    expect((await logOut(ask(SITE))).status).toBe(204);
    expect((await logOut(ask({ ...SITE, host: "10.0.0.1", "x-forwarded-host": "bos.example" }))).status).toBe(204);
    expect(endSession).toHaveBeenCalledTimes(2);
  });
});

describe("deleting an account", () => {
  it("AC-LG-014-3: deletes the person who is logged in, drops the cookie and goes home", async () => {
    expect(await (await deleteAccount(ask(SITE, " ลบบัญชี "))).json()).toEqual({ next: "/", fresh: true });
    expect(rpc).toHaveBeenCalledExactlyOnceWith("delete_account", { p_user: "me" });
    expect(dropCookie).toHaveBeenCalledWith("bos_session");
  });

  it.each(["", "ลบ", "ลบบัญชีของฉัน", "ลบ บัญชี", "delete"])("AC-LG-014-2: %j deletes nothing", async (word) => {
    expect((await (await deleteAccount(ask(SITE, word))).json()).errors.confirm).toContain("บัญชีของคุณยังอยู่");
    expect(rpc).not.toHaveBeenCalled();
  });

  it("a guest is sent to login", async () => {
    getMember.mockResolvedValue(null);
    expect(await (await deleteAccount(ask(SITE))).json()).toEqual({ next: "/login?for=account&next=%2Faccount%2Fdelete" });
    expect(rpc).not.toHaveBeenCalled();
  });

  it.each([
    ["someone with a group", { data: "in_use", error: null }, "คุณยังมีก๊วน"],
    ["AC-LG-014-7: a broken database", { data: null, error: { message: "down" } }, "ลบบัญชีไม่สำเร็จ ยังไม่มีอะไรเปลี่ยน ลองอีกครั้ง"],
  ])("%s stays logged in and is told why", async (_, reply, text) => {
    rpc.mockResolvedValue(reply);
    expect((await (await deleteAccount(ask(SITE))).json()).message).toContain(text);
    expect(dropCookie).not.toHaveBeenCalled();
  });
});
