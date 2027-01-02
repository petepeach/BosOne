import { describe, expect, it } from "vitest";
import { cardPeriods, feeText, hasRoom, isCancelled, placesText, upcoming, viewPeriods, type GroupView } from "@/lib/group-view";
import { accessTo } from "@/lib/server/group-views";

const at = (time: string, day = "2027-01-09") => new Date(`${day}T${time}:00+07:00`);
type Times = [starts: string, ends: string, people?: number, capacity?: number];
const group = (id: string, now: Date, periods: Times[], date = "2027-01-09"): GroupView => ({
  id, name: id, date, skill: null, fee: null, court: { id: 1, name: "court", district: "บางนา" },
  ...viewPeriods(date, periods.map(([starts, ends, people = 1, capacity = 10], i) => ({
    id: `${id}${i}`, starts: `${starts}:00`, ends: `${ends}:00`, courts: 1, people, capacity,
  })), now),
});
const labels = (g: GroupView) => g.periods.map(placesText);

describe("a group and its periods", () => {
  it("AC-GS-026-1: counts each period on its own", () => {
    const g = group("a", at("12:00"), [["19:00", "20:00", 18, 20], ["20:00", "22:00", 26, 40]]);
    expect(g.time).toBe("19:00–22:00");
    expect(g.periods.map((p) => p.time)).toEqual(["19:00–20:00", "20:00–22:00"]);
    expect(labels(g)).toEqual(["ว่าง 2 ที่", "ว่าง 14 ที่"]);
  });

  it("starts and ends at the very minute, in Thailand", () => {
    const states = (time: string) => labels(group("a", at(time), [["19:00", "20:00"]]));
    expect(states("18:59")).toEqual(["ว่าง 9 ที่"]);
    expect(states("19:00")).toEqual(["เริ่มแล้ว"]);
    expect(states("19:59")).toEqual(["เริ่มแล้ว"]);
    expect(states("20:00")).toEqual(["ผ่านไปแล้ว"]);
  });

  it("shows midnight as 24:00, and the period lasts until then", () => {
    const g = group("a", at("23:59"), [["22:00", "24:00"]]);
    expect(g.time).toBe("22:00–24:00");
    expect(labels(g)).toEqual(["เริ่มแล้ว"]);
    expect(labels(group("a", at("00:00", "2027-01-10"), [["22:00", "24:00"]]))).toEqual(["ผ่านไปแล้ว"]);
  });

  it("never shows places below zero, and a full period that started says so", () => {
    expect(labels(group("a", at("12:00"), [["19:00", "20:00", 11, 10]]))).toEqual(["เต็มแล้ว"]);
    expect(labels(group("a", at("19:30"), [["19:00", "20:00", 10, 10]]))).toEqual(["เริ่มแล้ว"]);
  });

  it("AC-GS-006-1, 006-3, 026-3 and 026-4: sorts by the next start and leaves out what has started", () => {
    const now = at("19:30");
    const list = [
      group("tomorrow", now, [["08:00", "09:00"]], "2027-01-10"),
      group("second-at-21", now, [["19:00", "20:00"], ["21:00", "22:00"]]),
      group("started", now, [["19:00", "20:00"]]),
      group("at-20", now, [["20:00", "22:00"]]),
      group("full-at-23", now, [["23:00", "24:00", 10, 10]]),
    ];
    expect(upcoming(list).map((g) => g.id)).toEqual(["at-20", "second-at-21", "full-at-23", "tomorrow"]);
  });

  it("AC-GS-026-2: a card has three periods that have not started, and says how many more", () => {
    const five: Times[] = ["10", "11", "12", "13", "14"].map((h) => [`${h}:00`, `${Number(h) + 1}:00`]);
    const early = cardPeriods(group("a", at("09:00"), five));
    expect([early.shown.map((p) => p.time.slice(0, 2)), early.more]).toEqual([["10", "11", "12"], 2]);
    const later = cardPeriods(group("a", at("10:30"), five));
    expect([later.shown.map((p) => p.time.slice(0, 2)), later.more]).toEqual([["10", "11", "12", "13"], 1]);
    expect(cardPeriods(group("a", at("09:00"), five.slice(0, 3))).more).toBe(0);
  });

  it("AC-CS-019-4: room counts only in a period that has not started", () => {
    expect(hasRoom(group("a", at("19:30"), [["19:00", "20:00"], ["20:00", "21:00", 10, 10]]))).toBe(false);
    expect(hasRoom(group("a", at("19:30"), [["19:00", "20:00", 10, 10], ["20:00", "21:00"]]))).toBe(true);
  });

  it("AC-GS-004-1 and 2: shows a price of 0, and nothing when it was left empty", () => {
    expect([null, 0, 150, 1250.5].map(feeText)).toEqual([null, "0 บาทต่อคน", "ประมาณ 150 บาทต่อคน", "ประมาณ 1,250.5 บาทต่อคน"]);
  });
});

describe("cancelled", () => {
  const two = (now: Date, cancelled: boolean[], whole = false): GroupView => ({
    ...group("a", now, []),
    ...viewPeriods("2027-01-09", cancelled.map((c, i) => ({
      id: `a${i}`, starts: `${19 + i}:00:00`, ends: `${20 + i}:00:00`, courts: 1, people: 1, capacity: 10, cancelled: c,
    })), now, whole),
  });
  it("AC-GS-020-2 and 021-2: a cancelled group has no room, is in no list, and says so also when its time has passed", () => {
    for (const time of ["12:00", "19:30", "23:00"]) {
      const g = two(at(time), [false, false], true);
      expect(isCancelled(g)).toBe(true);
      expect(g.periods.map((p) => p.state)).toEqual(["cancelled", "cancelled"]);
      expect([hasRoom(g), upcoming([g])]).toEqual([false, []]);
    }
  });
  it("AC-GS-030-4: one cancelled period does not cancel the group, and is not on its card", () => {
    const g = two(at("12:00"), [true, false]);
    expect(isCancelled(g)).toBe(false);
    expect(labels(g)).toEqual(["ถูกยกเลิก", "ว่าง 9 ที่"]);
    expect(cardPeriods(g).shown.map((p) => p.id)).toEqual(["a1"]);
    expect(upcoming([g])).toHaveLength(1);
  });
});

describe("who sees what", () => {
  const of = (mine: number[], cancelled: number[] = [], removed: number[] = [], hidden = false) => ({
    organizerId: "org", hidden,
    periods: mine.map((n, i) => ({
      mine: Array.from({ length: n }, () => ({ id: "x" })), cancelledAt: cancelled.includes(i) ? "2027-01-01" : null,
      removed: removed.includes(i) ? [{ blocks: true }] : [],
    })),
  });
  it("AC-GS-008-1, 008-2 and 007-5: names for people in any period, the button for the organizer", () => {
    expect(accessTo(of([0, 0]), null)).toEqual({ group: true, people: false, manage: false, hide: false, history: false });
    expect(accessTo(of([0, 0]), { id: "someone", is_admin: false })).toEqual({ group: true, people: false, manage: false, hide: false, history: false });
    expect(accessTo(of([0, 1]), { id: "player", is_admin: false })).toEqual({ group: true, people: true, manage: false, hide: false, history: false });
    expect(accessTo(of([1, 1]), { id: "org", is_admin: false })).toEqual({ group: true, people: true, manage: true, hide: false, history: false });
  });
  it("AC-GS-005-5, 008-4 and 018-5: an Admin sees and manages every group, also one they were taken out of", () => {
    for (const group of [of([0, 0]), of([0, 1]), of([0, 0], [], [1]), of([0, 0], [0, 1])]) {
      expect(accessTo(group, { id: "admin", is_admin: true })).toEqual({ group: true, people: true, manage: true, hide: true, history: true });
    }
  });
  it("AC-GS-030-12 and 030-13: keeps the contact for someone whose period was cancelled, but not when they were taken out of another", () => {
    expect(accessTo(of([1, 0], [0]), { id: "player", is_admin: false }).people).toBe(true);
    expect(accessTo(of([1, 0], [0], [1]), { id: "player", is_admin: false }).people).toBe(false);
    expect(accessTo(of([1, 1, 0], [0], [2]), { id: "player", is_admin: false }).people).toBe(true); // still in the second period
  });
  it("AC-GS-023-1 to 023-6: a hidden group exists only for people in it and Admin, and only Admin hides it", () => {
    const sees = (group: ReturnType<typeof of>, id: string | null, is_admin = false) => accessTo(group, id === null ? null : { id, is_admin });
    const nobody = { group: false, people: false, manage: false, hide: false, history: false };
    expect(sees(of([0, 0], [], [], true), null)).toEqual(nobody);
    expect(sees(of([0, 0], [], [], true), "someone")).toEqual(nobody);
    expect(sees(of([0, 0], [], [1], true), "taken out")).toEqual(nobody);
    expect(sees(of([1, 0], [0], [1], true), "taken out")).toEqual(nobody); // what is left was cancelled
    expect(sees(of([0, 1], [], [0], true), "player")).toEqual({ group: true, people: true, manage: false, hide: false, history: false }); // out of one, in the other
    expect(sees(of([1, 1], [], [], true), "org")).toEqual({ group: true, people: true, manage: true, hide: false, history: false });
    expect(sees(of([0, 0], [], [], true), "admin", true)).toEqual({ group: true, people: true, manage: true, hide: true, history: true });
  });
  it("AC-LG-014-8: a group whose organizer deleted their account is managed by nobody but Admin", () => {
    const gone = { ...of([0, 1]), organizerId: null };
    expect(accessTo({ ...of([0, 0]), organizerId: null }, null)).toEqual({ group: true, people: false, manage: false, hide: false, history: false });
    expect(accessTo(gone, { id: "player", is_admin: false })).toEqual({ group: true, people: true, manage: false, hide: false, history: false });
    expect(accessTo(gone, { id: "admin", is_admin: true }).manage).toBe(true);
  });
});
