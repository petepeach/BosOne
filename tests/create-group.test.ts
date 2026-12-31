import { beforeEach, expect, it, vi } from "vitest";
import { COURT_GONE, type GroupInput } from "@/lib/group-rules";
import { createGroup } from "@/lib/server/groups";

const rpc = vi.fn();
vi.mock("@/lib/server/supabase", () => ({ adminClient: () => ({ rpc }) }));
const ID = "00000000-0000-4000-8000-000000000001";
const input = (extra: Partial<GroupInput> = {}): GroupInput => ({
  name: "ก๊วน", courtId: "1", date: "2099-01-01", skill: "", fee: "", contact: "",
  periods: [{ start: "19:00", end: "20:00", courts: "1", capacity: "2" }], ...extra,
});
beforeEach(() => void rpc.mockReset());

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
