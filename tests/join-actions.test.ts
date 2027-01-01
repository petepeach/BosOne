import { beforeEach, expect, it, vi } from "vitest";
import { joinGroupAction, leaveGroupAction } from "@/app/group-actions";

const { rpc, getMember, revalidatePath } = vi.hoisted(() => ({ rpc: vi.fn(), getMember: vi.fn(), revalidatePath: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath }));
vi.mock("@/lib/server/member", () => ({ getMember }));
vi.mock("@/lib/server/supabase", () => ({ adminClient: () => ({ rpc: (...sent: unknown[]) => ({ abortSignal: () => rpc(...sent) }) }) }));

const G = "00000000-0000-4000-8000-000000000001";
const P = "00000000-0000-4000-8000-000000000002";
beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  getMember.mockResolvedValue({ id: "me" });
  rpc.mockResolvedValue({ data: [], error: null });
});

it("joins the person who is logged in, and shows the new numbers", async () => {
  expect(await joinGroupAction(G, [P], "1900")).toEqual({});
  expect(rpc).toHaveBeenCalledWith("join_group", { p_user: "me", p_group: G, p_periods: [P] });
  expect(revalidatePath.mock.calls.flat()).toEqual([`/groups/${G}`, "/groups", "/my-groups"]);
});

it("AC-GS-009-2, 027-11, AC-LG-011-2 and 012-2: a guest goes to login with the choice, and nothing is joined", async () => {
  getMember.mockResolvedValue(null);
  const to = (path: string) => ({ next: `/login?for=join&next=${encodeURIComponent(path)}` });
  expect(await joinGroupAction(G, [P], "1900.2000")).toEqual(to(`/groups/${G}?join=1900.2000`));
  expect(await joinGroupAction(G, [P])).toEqual(to(`/groups/${G}`));
  expect(await joinGroupAction(G, [P], "1900&next=//other.example")).toEqual(to(`/groups/${G}`));
  expect(await leaveGroupAction(G, P)).toEqual({ next: `/login?next=${encodeURIComponent(`/groups/${G}`)}` });
  expect(rpc).not.toHaveBeenCalled();
});

it("says why it did not work, and still shows the new numbers", async () => {
  rpc.mockResolvedValue({ data: [{ starts: "19:00:00", ends: "20:00:00", reason: "full" }], error: null });
  expect(await joinGroupAction(G, [P])).toEqual({ message: "มีคนเข้าร่วมก่อนพอดี ก๊วนเต็มแล้ว" });
  expect((await joinGroupAction(G, [P], "1900")).message).toContain("ช่วง 19:00–20:00 น. เต็มก่อนพอดี");
  rpc.mockResolvedValue({ data: "started", error: null });
  expect(await leaveGroupAction(G, null)).toEqual({ message: "เริ่มแล้ว จึงออกไม่ได้" });
  expect(rpc).toHaveBeenLastCalledWith("leave_group", { p_user: "me", p_group: G, p_period: null });
  expect(revalidatePath).toHaveBeenCalledTimes(9);
  rpc.mockResolvedValue({ data: "organizer", error: null });
  expect(await leaveGroupAction(G, P)).toEqual({ message: "ออกไม่สำเร็จ ลองอีกครั้ง" });
});

it("never sends nonsense to the database, and never shows its errors", async () => {
  for (const [group, periods] of [["x", [P]], [G, ["x"]], [G, "x"], [G, null], [G, Array(51).fill(P)]] as [string, string[]][]) {
    expect(await joinGroupAction(group, periods)).toEqual({ message: "เข้าร่วมไม่สำเร็จ ลองอีกครั้ง" });
  }
  for (const [group, period] of [["x", P], [G, "x"], [G, undefined]] as [string, string][]) {
    expect(await leaveGroupAction(group, period)).toEqual({ message: "ออกไม่สำเร็จ ลองอีกครั้ง" });
  }
  expect(rpc).not.toHaveBeenCalled();
  rpc.mockResolvedValue({ data: null, error: { message: "secret detail" } });
  expect(await joinGroupAction(G, [P])).toEqual({ message: "เข้าร่วมไม่สำเร็จ ลองอีกครั้ง" });
});
