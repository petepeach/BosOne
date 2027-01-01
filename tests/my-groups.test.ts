import { describe, expect, it } from "vitest";
import { viewPeriods } from "@/lib/group-view";
import { joinedLines, organizedLines, sortMyGroups, type MyGroup } from "@/lib/my-groups";

const now = new Date("2027-01-09T19:30:00+07:00");
/** A group with a period for each start, one hour long. `mine` are the places of the periods this member is in. */
const entry = (id: string, date: string, starts: number[], mine = starts.map((_, i) => i), removed: number[] = []): MyGroup => ({
  group: {
    id, name: id, date, skill: null, fee: null, court: { id: 1, name: "court", district: "บางนา" },
    ...viewPeriods(date, starts.map((h, i) => ({ id: `${id}${i}`, starts: `${h}:00:00`, ends: `${h + 1}:00:00`, courts: 1, people: 9 + i, capacity: 20 })), now),
  },
  mine: mine.map((i) => `${id}${i}`), removed: removed.map((i) => `${id}${i}`),
});
const ids = (list: MyGroup[]) => list.map(({ group }) => group.id);

describe("my groups", () => {
  it("AC-GS-012-1: what is to come is on top, soonest first, and what is over is below, latest first", () => {
    const { coming, over } = sortMyGroups([
      entry("later", "2027-01-10", [10]),
      entry("old", "2026-12-25", [18]),
      entry("tonight", "2027-01-09", [21]),
      entry("playing", "2027-01-09", [19]),
      entry("yesterday", "2027-01-08", [18]),
    ]);
    expect(ids(coming)).toEqual(["playing", "tonight", "later"]);
    expect(ids(over)).toEqual(["yesterday", "old"]);
  });

  it("is over when the last period of this member has ended, although the group goes on", () => {
    const { coming, over } = sortMyGroups([entry("first-only", "2027-01-09", [18, 20], [0]), entry("both", "2027-01-09", [18, 20])]);
    expect([ids(coming), ids(over)]).toEqual([["both"], ["first-only"]]);
  });

  it("AC-GS-012-2: one period says group, until it has ended", () => {
    const text = (e: MyGroup) => joinedLines(e).map((l) => l.text);
    expect(text(entry("a", "2027-01-10", [19]))).toEqual(["อยู่ในก๊วน"]);
    expect(text(entry("a", "2027-01-09", [19]))).toEqual(["อยู่ในก๊วน"]); // started, not ended
    expect(text(entry("a", "2027-01-09", [18]))).toEqual(["ผ่านไปแล้ว"]);
  });

  it("AC-GS-012-7: of several periods, only those this member is in", () => {
    expect(joinedLines(entry("a", "2027-01-09", [18, 20, 21], [0, 2])).map((l) => [l.time, l.text, l.over])).toEqual([
      ["18:00–19:00", "ผ่านไปแล้ว", true], ["21:00–22:00", "อยู่ในช่วงนี้", false],
    ]);
  });

  it("AC-GS-012-8: the organizer sees how full every period is", () => {
    expect(organizedLines(entry("a", "2027-01-10", [19, 20])).map((l) => [l.time, l.text])).toEqual([
      ["19:00–20:00", "9/20 คน"], ["20:00–21:00", "10/20 คน"],
    ]);
  });
});

describe("taken out by the organizer", () => {
  const text = (e: MyGroup) => joinedLines(e).map((l) => [l.text, Boolean(l.removed)]);
  it("AC-GS-012-2: says so, also when the group is over", () => {
    expect(text(entry("a", "2027-01-10", [19], [], [0]))).toEqual([["ถูกนำออก", true]]);
    expect(text(entry("a", "2027-01-08", [19], [], [0]))).toEqual([["ถูกนำออก", true]]);
  });
  it("AC-GS-012-7: only at that period", () => {
    expect(text(entry("a", "2027-01-10", [18, 19, 20], [2], [0]))).toEqual([["ถูกนำออก", true], ["อยู่ในช่วงนี้", false]]);
  });
  it("moves down when the last of these periods has ended", () => {
    const { coming, over } = sortMyGroups([entry("a", "2027-01-10", [19], [], [0]), entry("b", "2027-01-08", [19], [], [0])]);
    expect([ids(coming), ids(over)]).toEqual([["a"], ["b"]]);
  });
});
