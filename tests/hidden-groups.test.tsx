import { render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { OpenGroups } from "@/components/home/open-groups";
import { addDays, thaiToday } from "@/lib/thai-date";
import { getMyGroups, getUpcomingGroups } from "@/lib/server/group-views";

const { rows } = vi.hoisted(() => ({ rows: { now: [] as unknown[] } }));
vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("@/lib/server/supabase", () => {
  // Every step of a question gives the same question, and waiting for it gives the rows
  const question: unknown = new Proxy(() => {}, {
    get: (_, step) => (step === "then" ? (done: (answer: unknown) => void) => done({ data: rows.now, error: null }) : () => question),
  });
  return { adminClient: () => question };
});

const group = (name: string, hidden: boolean, period = {}) => ({
  id: name, name, hidden, organizerId: "org", date: addDays(thaiToday(), 1), skill: null, fee: null, editedAt: null, cancelledAt: null,
  court: { id: 1, name: "สนาม", district: "พระนคร", address: "", hidden: false },
  periods: [{ id: `${name} 1`, starts: "19:00:00", ends: "20:00:00", courts: 1, capacity: 5, cancelledAt: null, people: [{ count: 1 }], mine: [], removed: [], ...period }],
});
const names = (groups: { name: string }[]) => groups.map(({ name }) => name);
beforeEach(() => {
  rows.now = [group("เปิดอยู่", false), group("ชื่อไม่ดี", true)];
});

it("AC-GS-023-1: the home page neither shows nor counts a hidden group", async () => {
  render(await OpenGroups());
  expect(screen.getByText("เปิดอยู่")).toBeTruthy();
  expect(screen.queryByText("ชื่อไม่ดี")).toBeNull();
  expect(screen.getByText("ก๊วนที่ยังมีที่ว่าง").textContent).toBe("1 ก๊วนที่ยังมีที่ว่าง");
});

it("AC-GS-023-1 and 023-5: the list leaves it out, and only tells an Admin that it is hidden", async () => {
  expect(names(await getUpcomingGroups(null))).toEqual(["เปิดอยู่"]);
  expect(names(await getUpcomingGroups({ id: "someone", is_admin: false }))).toEqual(["เปิดอยู่"]);
  const organizer = await getUpcomingGroups({ id: "org", is_admin: false });
  expect(names(organizer).sort()).toEqual(["ชื่อไม่ดี", "เปิดอยู่"].sort());
  expect(JSON.stringify(organizer)).not.toContain("hidden");
  const admin = await getUpcomingGroups({ id: "admin", is_admin: true });
  expect(admin.map((g) => [g.name, g.hidden])).toEqual(expect.arrayContaining([["เปิดอยู่", undefined], ["ชื่อไม่ดี", true]]));
});

it("AC-GS-023-6: someone who was taken out of a hidden group does not have it in their list", async () => {
  const out = { removed: [{ blocks: true }] };
  const me = { id: "james", is_admin: false };
  rows.now = [group("เปิดอยู่", false, out), group("ชื่อไม่ดี", true, out)];
  expect((await getMyGroups(me)).joined.map(({ group }) => group.name)).toEqual(["เปิดอยู่"]);
  rows.now = [group("ชื่อไม่ดี", false, out)]; // shown again
  expect((await getMyGroups(me)).joined).toHaveLength(1);
});
