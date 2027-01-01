import { beforeEach, expect, it, vi } from "vitest";
import { cancelGroupAction, editGroupAction } from "@/app/group-actions";
import { CANCEL_FAILED, CANCEL_STARTED, EDIT_FAILED, editForm, JUST_STARTED, STALE } from "@/lib/edit-rules";
import { viewPeriods, type GroupView } from "@/lib/group-view";

const { rpc, hours, getMember, mayManage, getGroupDetails } = vi.hoisted(() => ({
  rpc: vi.fn(), hours: vi.fn(), getMember: vi.fn(), mayManage: vi.fn(), getGroupDetails: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/server/member", () => ({ getMember }));
vi.mock("@/lib/server/group-views", () => ({ mayManage, getGroupDetails }));
vi.mock("@/lib/server/supabase", () => ({
  adminClient: () => ({
    rpc: (...sent: unknown[]) => ({ abortSignal: () => rpc(...sent) }),
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: hours }) }) }),
  }),
}));

const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const [G, P, Q] = [id(1), id(2), id(3)];
const SEEN = "2027-01-01T10:00:00.123456+00:00";
const view = (date = "2099-01-02"): GroupView => ({
  id: G, name: "ก๊วน", date, skill: null, fee: null, court: { id: 1, name: "court", district: "บางนา" },
  ...viewPeriods(date, [[P, 19], [Q, 20]].map(([id, h]) => ({
    id: String(id), starts: `${h}:00:00`, ends: `${Number(h) + 1}:00:00`, courts: 1, people: 3, capacity: 10,
  })), new Date()),
});
const input = editForm(view(), "LINE: x");
const save = (confirmed: string[] = [], sent = input) => editGroupAction(G, SEEN, sent, confirmed);
const answers = (answer: string, periods?: object[]) => rpc.mockResolvedValueOnce({ data: { answer, periods } });

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  getMember.mockResolvedValue({ id: "me" });
  mayManage.mockResolvedValue(true);
  getGroupDetails.mockResolvedValue({ group: view(), canManage: true, managedFor: null });
  hours.mockResolvedValue({ data: { opening_hours: "10:00–22:00" }, error: null });
});

it("AC-GS-019-1: saves with the ids, what was seen and what was confirmed", async () => {
  answers("saved");
  expect(await save([P])).toEqual({ next: `/groups/${G}/manage?saved=1` });
  expect(rpc).toHaveBeenCalledWith("edit_group", expect.objectContaining({
    p_user: "me", p_group: G, p_seen: SEEN, p_contact: "LINE: x", p_confirmed: [P],
    p_periods: [{ id: P, start: "19:00", end: "20:00", courts: 1, capacity: 10 }, { id: Q, start: "20:00", end: "21:00", courts: 1, capacity: 10 }],
  }));
});

it("AC-GS-018-9: an Admin reads about the organizer, not about themselves", async () => {
  const sent = { ...input, periods: [{ ...input.periods[0], capacity: "1" }, input.periods[1]] };
  expect((await save([], sent)).errors?.periods?.[0].capacity).toBe("ต้องรับอย่างน้อย 2 คน รวมคุณ");
  getGroupDetails.mockResolvedValueOnce({ group: view(), canManage: true, managedFor: "ต้น" });
  expect((await save([], sent)).errors?.periods?.[0].capacity).toBe("ต้องรับอย่างน้อย 2 คน รวมคนจัด");
});

it("explains every answer of the database", async () => {
  answers("too_few", [{ id: Q, people: 3 }]);
  expect(await save()).toEqual({ errors: { periods: [{}, { capacity: "ตอนนี้มี 3 คน จำนวนสูงสุดต้องไม่ต่ำกว่า 3" }] } });
  answers("confirm", [{ id: P, people: 2, starts: "19:00:00", ends: "20:00:00" }]);
  expect(await save()).toEqual({ ask: [{ id: P, time: "19:00–20:00", people: 2 }] });
  answers("stale");
  expect(await save()).toEqual({ message: STALE, reload: true });
  answers("started");
  expect(await save()).toEqual({ message: JUST_STARTED, reload: true });
  answers("court_unavailable");
  expect((await save()).errors?.courtId).toBeTruthy();
  answers("locked");
  expect(await save()).toEqual({ next: `/groups/${G}/manage` });
});

it("AC-GS-018-3, 019-6 and 021-3: refuses a guest, anyone else, and a group that is over or cancelled", async () => {
  getMember.mockResolvedValueOnce(null);
  expect(await save()).toEqual({ next: `/login?next=${encodeURIComponent(`/groups/${G}/edit`)}`, keep: true });
  for (const details of [null, { group: view(), canManage: false }]) {
    getGroupDetails.mockResolvedValueOnce(details);
    expect(await save()).toEqual({ message: EDIT_FAILED });
  }
  getGroupDetails.mockResolvedValueOnce({ group: view("2020-01-02"), canManage: true });
  expect(await save()).toEqual({ next: `/groups/${G}/manage` });
  expect(rpc).not.toHaveBeenCalled();
});

it("never sends a wrong form or nonsense to the database, and never shows its errors", async () => {
  expect((await save([], { ...input, name: "" })).errors).toEqual({ name: "ใส่ชื่อก๊วน" });
  const bad = "x" as never;
  for (const send of [
    () => editGroupAction(bad, SEEN, input, []), () => editGroupAction(G, bad, input, []),
    () => editGroupAction(G, SEEN, input, bad), () => editGroupAction(G, SEEN, input, [bad]),
  ]) expect(await send()).toEqual({ message: EDIT_FAILED });
  expect(rpc).not.toHaveBeenCalled();
  rpc.mockResolvedValue({ data: null, error: { message: "secret detail" } });
  expect(await save()).toEqual({ message: EDIT_FAILED });
  expect(await cancelGroupAction(G)).toEqual({ message: CANCEL_FAILED });
});

it("AC-GS-020-2, 020-5 and 018-3: cancels for the organizer only, and not after the start", async () => {
  rpc.mockResolvedValueOnce({ data: "cancelled" }).mockResolvedValueOnce({ data: "started" });
  expect(await cancelGroupAction(G)).toEqual({ next: `/groups/${G}/manage?cancelled=1` });
  expect(await cancelGroupAction(G)).toEqual({ message: CANCEL_STARTED });
  rpc.mockClear();
  mayManage.mockResolvedValueOnce(false);
  expect(await cancelGroupAction(G)).toEqual({ message: CANCEL_FAILED });
  expect(await cancelGroupAction("x")).toEqual({ message: CANCEL_FAILED });
  getMember.mockResolvedValueOnce(null);
  expect(await cancelGroupAction(G)).toEqual({ next: `/login?next=${encodeURIComponent(`/groups/${G}/manage`)}` });
  expect(rpc).not.toHaveBeenCalled();
});
