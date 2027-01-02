import { beforeEach, expect, it, vi } from "vitest";
import { joinGroupAction, leaveGroupAction, setGroupHiddenAction } from "@/app/group-actions";

const { rpc, getMember, mayHide, maySee, revalidatePath } = vi.hoisted(() => ({
  rpc: vi.fn(), getMember: vi.fn(), mayHide: vi.fn(), maySee: vi.fn(), revalidatePath: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidatePath }));
vi.mock("@/lib/server/member", () => ({ getMember }));
vi.mock("@/lib/server/group-views", () => ({ mayHide, maySee }));
vi.mock("@/lib/server/supabase", () => ({ adminClient: () => ({ rpc: (...sent: unknown[]) => ({ abortSignal: () => rpc(...sent) }) }) }));

const G = "00000000-0000-4000-8000-000000000001";
const P = "00000000-0000-4000-8000-000000000002";
const FAILED = { message: "ซ่อนก๊วนไม่สำเร็จ ลองอีกครั้ง" };
beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  getMember.mockResolvedValue({ id: "me" });
  mayHide.mockResolvedValue(true);
  maySee.mockResolvedValue(true);
  rpc.mockResolvedValue({ data: "done" });
});

it("AC-GS-023-1 and 023-4: hides and shows for the Admin who is logged in, and the pages are new", async () => {
  for (const hidden of [true, false]) {
    expect(await setGroupHiddenAction(G, hidden)).toEqual({});
    expect(rpc).toHaveBeenLastCalledWith("set_group_hidden", { p_user: "me", p_group: G, p_hidden: hidden });
  }
  for (const path of [`/groups/${G}`, `/groups/${G}/manage`, "/groups", "/my-groups"]) expect(revalidatePath).toHaveBeenCalledWith(path);
});

it("AC-GS-023-2: refuses a guest and anyone who is not Admin, before the database is asked", async () => {
  mayHide.mockResolvedValue(false);
  expect(await setGroupHiddenAction(G, true)).toEqual(FAILED);
  getMember.mockResolvedValue(null);
  expect(await setGroupHiddenAction(G, true)).toEqual({ next: `/login?next=${encodeURIComponent(`/groups/${G}/manage`)}` });
  expect(rpc).not.toHaveBeenCalled();
});

it("refuses nonsense, and never shows an error of the database", async () => {
  expect(await setGroupHiddenAction("x", true)).toEqual(FAILED);
  expect(await setGroupHiddenAction(G, "yes" as never)).toEqual({ message: "แสดงก๊วนไม่สำเร็จ ลองอีกครั้ง" });
  expect(rpc).not.toHaveBeenCalled();
  rpc.mockResolvedValue({ data: null, error: { message: "secret detail" } });
  expect(await setGroupHiddenAction(G, true)).toEqual(FAILED);
});

it("joining a group that was hidden meanwhile fails, and the page is asked for again", async () => {
  rpc.mockResolvedValue({ data: null, error: { message: "unknown_group" } });
  expect(await joinGroupAction(G, [P])).toEqual({ message: "เข้าร่วมไม่สำเร็จ ลองอีกครั้ง" });
  expect(revalidatePath).toHaveBeenCalledWith(`/groups/${G}`);
});

it("leaving the last period of a hidden group goes to the list", async () => {
  rpc.mockResolvedValue({ data: "left" });
  expect(await leaveGroupAction(G, P)).toEqual({});
  maySee.mockResolvedValue(false);
  expect(await leaveGroupAction(G, P)).toEqual({ next: "/groups", gone: true });
  maySee.mockRejectedValue(new Error("no answer")); // they did leave
  expect(await leaveGroupAction(G, P)).toEqual({});
});
