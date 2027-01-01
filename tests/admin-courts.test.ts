import { expect, it } from "vitest";
import { readCourtId, searchByName, sortByLastCheck } from "@/lib/admin-courts";

const court = (id: number, name: string, checkedOn: string) => ({ id, name, checkedOn, district: "บางนา", hidden: false });

it("AC-CS-011-1: the longest unchecked court comes first, then by name", () => {
  const list = [court(1, "ข", "2026-12-20"), court(2, "ค", "2026-11-02"), court(3, "ก", "2026-12-20")];
  expect(sortByLastCheck(list).map(({ id }) => id)).toEqual([2, 3, 1]);
});

it("AC-CS-011-2: finds part of a name, whatever the capitals and spaces", () => {
  const list = [court(1, "คอร์ทสมมติ หัวหมาก", "2026-01-01"), court(2, "Smash Club", "2026-01-01"), court(3, "น้ำใส", "2026-01-01")];
  const ids = (text: string) => searchByName(list, text).map(({ id }) => id);
  expect(ids("หัวหมาก")).toEqual([1]);
  expect(ids("  smash  club")).toEqual([2]);
  expect(ids("น้ํา")).toEqual([3]); // the same vowel, typed as two characters
  expect(ids("")).toEqual([1, 2, 3]);
  expect(ids("ไม่มี")).toEqual([]);
});

it("takes only numbers that can be a court", () => {
  expect(readCourtId("12")).toBe(12);
  for (const wrong of ["0", "-1", "1.5", "1e3", "x", "", null, undefined, "9".repeat(16)]) expect(readCourtId(wrong)).toBeNull();
});
