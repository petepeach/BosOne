import { beforeEach, expect, it, vi } from "vitest";
import { COURT_GONE, type GroupInput } from "@/lib/group-rules";
import { createGroup } from "@/lib/server/groups";

const rpc = vi.fn();
const hours = vi.fn();
vi.mock("@/lib/server/supabase", () => ({
  adminClient: () => ({ rpc, from: () => ({ select: () => ({ eq: () => ({ maybeSingle: hours }) }) }) }),
}));
const ID = "00000000-0000-4000-8000-000000000001";
const input = (extra: Partial<GroupInput> = {}): GroupInput => ({
  name: "ก๊วน", courtId: "1", date: "2099-01-01", skill: "", fee: "", contact: "",
  periods: [{ start: "19:00", end: "20:00", courts: "1", capacity: "2" }], ...extra,
});
beforeEach(() => {
  rpc.mockReset();
  hours.mockReset().mockResolvedValue({ data: { opening_hours: "10:00–22:00" }, error: null });
});

it("saves for the member it is given and returns the group", async () => {
  rpc.mockResolvedValue({ data: "group", error: null });
  expect(await createGroup("me", ID, input())).toEqual({ id: "group" });
  expect(rpc).toHaveBeenCalledWith("create_group", expect.objectContaining({ p_organizer: "me", p_request: ID, p_contact: null, p_fee: null }));
});

it("AC-GS-025-7: never saves a wrong form", async () => {
  expect(await createGroup("me", ID, input({ name: "" }))).toEqual({ errors: { name: "ใส่ชื่อก๊วน" } });
  await expect(createGroup("me", "not an id", input())).rejects.toThrow();
  expect(rpc).not.toHaveBeenCalled();
});

it("explains what the database refuses", async () => {
  rpc.mockResolvedValue({ data: null, error: { message: "court_unavailable" } });
  expect(await createGroup("me", ID, input())).toEqual({ errors: { courtId: COURT_GONE } });
  rpc.mockResolvedValue({ data: null, error: { message: "start_passed" } });
  expect(await createGroup("me", ID, input({ date: "2020-01-01" }))).toEqual({ errors: { periods: [{ start: "เวลาเริ่มต้องยังไม่ผ่านไป" }] } });
  rpc.mockResolvedValue({ data: null, error: { message: "other" } });
  await expect(createGroup("me", ID, input())).rejects.toThrow("other");
});

it("AC-GS-003-10: refuses an end after closing, whatever the browser sent", async () => {
  const late = input({ periods: [{ start: "19:00", end: "22:30", courts: "1", capacity: "2" }] });
  expect(await createGroup("me", ID, { ...late, openingHours: "10:00–24:00" } as GroupInput)).toEqual({
    errors: { periods: [{ end: "สนามปิด 22:00 น. เลือกเวลาจบไม่เกินเวลานี้" }] },
  });
  expect(rpc).not.toHaveBeenCalled();
});

it("AC-GS-003-12: refuses a start before opening, whatever the browser sent", async () => {
  const early = input({ periods: [{ start: "09:30", end: "11:00", courts: "1", capacity: "2" }] });
  expect(await createGroup("me", ID, early)).toEqual({ errors: { periods: [{ start: "สนามเปิด 10:00 น. เลือกเวลาเริ่มตั้งแต่เวลานี้" }] } });
  expect(rpc).not.toHaveBeenCalled();
});

it("AC-GS-003-11: refuses a day on which the court is closed", async () => {
  hours.mockResolvedValue({ data: { opening_hours: "จ.-ศ. 10:00–23:00" }, error: null });
  expect(await createGroup("me", ID, input({ date: "2099-01-03" }))).toEqual({ errors: { date: "สนามปิดในวันที่เลือก เลือกวันอื่น" } }); // a Saturday
  expect(rpc).not.toHaveBeenCalled();
});

it("saves nothing when the opening hours could not be read from the database", async () => {
  hours.mockResolvedValue({ data: null, error: { message: "down" } });
  await expect(createGroup("me", ID, input())).rejects.toThrow("down");
  expect(rpc).not.toHaveBeenCalled();
});

it("says when the group was already made and could not take the change", async () => {
  rpc.mockResolvedValue({ data: null, error: { message: "people_joined", details: ID } });
  expect(await createGroup("me", ID, input())).toEqual({ id: ID, unchanged: true });
});
