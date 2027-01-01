import { beforeEach, expect, it, vi } from "vitest";
import { addBackAction, addGuestAction, removePersonAction } from "@/app/group-actions";

const { rpc, getMember, mayManage, revalidatePath } = vi.hoisted(() => ({ rpc: vi.fn(), getMember: vi.fn(), mayManage: vi.fn(), revalidatePath: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath }));
vi.mock("@/lib/server/member", () => ({ getMember }));
vi.mock("@/lib/server/group-views", () => ({ mayManage }));
vi.mock("@/lib/server/supabase", () => ({ adminClient: () => ({ rpc: (...sent: unknown[]) => ({ abortSignal: () => rpc(...sent) }) }) }));

const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const [G, P, X] = [id(1), id(2), id(3)];
const all = [() => addGuestAction(G, X, "ก้อง", [P]), () => removePersonAction(G, X, false), () => addBackAction(G, X, P)];
beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  getMember.mockResolvedValue({ id: "me" });
  mayManage.mockResolvedValue(true);
});

it("sends each change, and shows the new numbers", async () => {
  rpc.mockResolvedValueOnce({ data: [] }).mockResolvedValueOnce({ data: "removed" }).mockResolvedValueOnce({ data: "added" });
  for (const change of all) expect(await change()).toEqual({});
  expect(rpc.mock.calls).toEqual([
    ["add_guest", { p_user: "me", p_group: G, p_guest: X, p_name: "ก้อง", p_periods: [P] }],
    ["remove_person", { p_user: "me", p_group: G, p_place: X, p_all: false }],
    ["add_back", { p_user: "me", p_group: G, p_removed: X, p_period: P }],
  ]);
  expect(mayManage).toHaveBeenCalledWith(G, { id: "me" });
  expect(revalidatePath).toHaveBeenCalledWith(`/groups/${G}/manage`);
});

it("AC-GS-018-3: refuses a guest and anyone who may not manage the group", async () => {
  mayManage.mockResolvedValue(false);
  for (const change of all) expect(await change()).toEqual({ reason: "failed" });
  getMember.mockResolvedValue(null);
  for (const change of all) expect(await change()).toEqual({ next: `/login?next=${encodeURIComponent(`/groups/${G}/manage`)}` });
  expect(rpc).not.toHaveBeenCalled();
});

it("shows that the page may not be opened any more when the rights of an Admin ended", async () => {
  const gone = async () => {
    for (const change of all) expect(await change()).toEqual({ reason: "failed" });
    expect(revalidatePath).toHaveBeenCalledWith(`/groups/${G}/manage`);
    revalidatePath.mockClear();
  };
  mayManage.mockResolvedValue(false);
  await gone();
  mayManage.mockResolvedValue(true); // and a moment later the database refuses
  rpc.mockResolvedValue({ data: null, error: { message: "not_allowed" } });
  await gone();
});

it("AC-GS-014-2, 014-4 and 029-2: checks the name and the periods again", async () => {
  expect(await addGuestAction(G, X, " ", [])).toEqual({ errors: { name: "ใส่ชื่อที่ใช้เรียก", periods: "เลือกอย่างน้อย 1 ช่วง" } });
  expect(await addGuestAction(G, X, "ก".repeat(31), [P])).toEqual({ errors: { name: "ชื่อยาวได้ไม่เกิน 30 ตัว" } });
  expect(rpc).not.toHaveBeenCalled();
});

it("says why it did not work", async () => {
  const refused = [{ starts: "19:00:00", ends: "20:00:00", reason: "full" }];
  rpc.mockResolvedValueOnce({ data: refused }).mockResolvedValueOnce({ data: "started" }).mockResolvedValueOnce({ data: "full" });
  expect(await all[0]()).toEqual({ refused });
  expect(await all[1]()).toEqual({ reason: "started" });
  expect(await all[2]()).toEqual({ reason: "full" });
  rpc.mockResolvedValue({ data: "organizer" });
  expect(await all[1]()).toEqual({ reason: "failed" });
});

it("never sends nonsense to the database, and never shows its errors", async () => {
  const bad = "x" as never;
  for (const change of [
    () => addGuestAction(G, bad, "ก้อง", [P]), () => addGuestAction(G, X, "ก้อง", bad), () => addGuestAction(G, X, "ก้อง", ["x"]),
    () => addGuestAction(G, X, "ก้อง", Array(51).fill(P)), () => removePersonAction(bad, X, true), () => addBackAction(G, X, bad),
  ]) expect(await change()).toEqual({ reason: "failed" });
  expect(rpc).not.toHaveBeenCalled();
  rpc.mockResolvedValue({ data: null, error: { message: "secret detail" } });
  for (const change of all) expect(await change()).toEqual({ reason: "failed" });
});
