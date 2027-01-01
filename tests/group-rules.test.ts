import { describe, expect, it } from "vitest";
import {
  breaksOf, checkGroup, emptyGroup, END_TIMES, nextPeriod, placesOf, TIMES, type GroupInput, type PeriodInput,
} from "@/lib/group-rules";
import { addDays, formatThaiDay, thaiToday } from "@/lib/thai-date";

const NOW = new Date("2027-01-05T12:00:00+07:00");
const period = (start: string, end: string, courts = "3", capacity = "20"): PeriodInput => ({ start, end, courts, capacity });
const form = (extra: Partial<GroupInput> = {}): GroupInput => ({
  name: "ก๊วนทดสอบ", courtId: "1", date: "2027-01-09", skill: "", fee: "", contact: "",
  periods: [period("19:00", "20:00")], ...extra,
});
const errorsOf = (extra: Partial<GroupInput>) => checkGroup(form(extra), { now: NOW }).errors;
const periodErrors = (...periods: PeriodInput[]) => errorsOf({ periods }).periods;

describe("editing", () => {
  const saved = {
    courtId: "1", date: "2027-01-05",
    periods: [{ id: "a", start: "11:00", end: "12:30", started: true }, { id: "b", start: "19:00", end: "20:00", started: false }],
  };
  const edit = (periods: PeriodInput[], openingHours: string | null = "10:00–22:00", extra: Partial<GroupInput> = {}) =>
    checkGroup(form({ date: "2027-01-05", periods, ...extra }), { now: NOW, saved, openingHours });
  const a = { ...period("11:00", "12:30"), id: "a" };
  const b = { ...period("19:00", "20:00"), id: "b" };

  it("AC-GS-030-8: a period that has started is not judged, and keeps its id", () => {
    const { errors, group } = edit([a, b]);
    expect(errors).toEqual({});
    expect(group?.periods.map((p) => p.id)).toEqual(["a", "b"]);
  });

  it("AC-GS-030-15 and 030-17: opening hours count only for a period that moves, a new one, or another court or day", () => {
    const closes = "สนามปิด 19:30 น. เลือกเวลาจบไม่เกินเวลานี้";
    expect(edit([a, b], "10:00–19:30").errors).toEqual({});
    expect(edit([a, { ...b, capacity: "30" }], "10:00–19:30").errors).toEqual({});
    expect(edit([a, { ...b, end: "20:30" }], "10:00–19:30").errors.periods?.[1]).toEqual({ end: closes });
    expect(edit([a, b, period("20:00", "21:00")], "10:00–19:30").errors.periods).toEqual([{}, {}, { end: closes }]);
    expect(edit([b], "10:00–19:30", { courtId: "2" }).errors.periods).toEqual([{ end: closes }]);
  });

  it("AC-GS-019-5 and 030-10: every other rule stays", () => {
    expect(edit([a, { ...b, courts: "0", capacity: "1" }]).errors.periods?.[1]).toEqual({
      courts: "ต้องมีอย่างน้อย 1 คอร์ท", capacity: "ต้องรับอย่างน้อย 2 คน รวมคุณ",
    });
    expect(edit([a, { ...b, start: "11:30" }]).errors.periods?.[1].start).toBe("เวลาเริ่มต้องยังไม่ผ่านไป");
    expect(edit([a, { ...b, start: "12:00" }]).errors.periods?.[1].overlap).toContain("11:00–12:30");
    expect(edit([a, { ...b, capacity: "90" }]).errors.total).toBeTruthy();
    expect(edit([]).errors.total).toBe("ใส่ช่วงเวลาอย่างน้อย 1 ช่วง");
  });
});

describe("the group form", () => {
  it("returns the values to save", () => {
    const input = form({ name: " ก๊วน ", fee: "๑๕๐.50", skill: "กลาง", contact: " LINE: test ", periods: [period("19:00", "20:00", "๓", "20")] });
    expect(checkGroup(input, { now: NOW })).toEqual({
      errors: {},
      group: {
        name: "ก๊วน", courtId: 1, date: "2027-01-09", skill: "กลาง", fee: 150.5, contact: "LINE: test",
        periods: [{ start: "19:00", end: "20:00", courts: 3, capacity: 20 }],
      },
    });
  });

  it("AC-GS-003-1 and 2: names every empty field", () => {
    const empty = form({ name: " ​", courtId: "", date: "", periods: [period("", "", "", "")] });
    expect(checkGroup(empty, { now: NOW }).errors).toEqual({
      name: "ใส่ชื่อก๊วน",
      courtId: "เลือกสนาม",
      date: "เลือกวันที่",
      periods: [
        { start: "เลือกเวลาเริ่ม", end: "เลือกเวลาจบ", courts: "ต้องมีอย่างน้อย 1 คอร์ท", capacity: "ต้องรับอย่างน้อย 2 คน รวมคุณ" },
      ],
    });
  });

  it("AC-GS-003-3: the start must still come, in Thai time", () => {
    const today = (start: string) => errorsOf({ date: "2027-01-05", periods: [period(start, "23:30")] }).periods?.[0].start;
    expect(today("11:30")).toBe("เวลาเริ่มต้องยังไม่ผ่านไป");
    expect(today("12:00")).toBe("เวลาเริ่มต้องยังไม่ผ่านไป");
    expect(today("12:30")).toBeUndefined();
    const second = errorsOf({ date: "2027-01-05", periods: [period("13:00", "14:00"), period("09:00", "10:00")] }).periods;
    expect(second).toEqual([{}, { start: "เวลาเริ่มต้องยังไม่ผ่านไป" }]);
    expect(checkGroup(form({ date: "2020-01-01" })).errors).toEqual({}); // a browser does not judge the time
  });

  it("AC-GS-003-4: the end comes after the start on the same day", () => {
    expect(periodErrors(period("19:00", "19:00"))).toEqual([{ end: "ต้องอยู่หลังเวลาเริ่ม" }]);
    expect(periodErrors(period("23:00", "01:00"))).toEqual([{ end: "ต้องอยู่หลังเวลาเริ่ม" }]);
    expect(periodErrors(period("24:00", "24:00"))?.[0].start).toBe("เลือกเวลาเริ่ม");
    expect(periodErrors(period("23:00", "24:30"))).toEqual([{ end: "เลือกเวลาจบ" }]);
  });

  const endAt = (openingHours: string | null, end: string, date = "2027-01-09") =>
    checkGroup(form({ date, periods: [period("19:00", end)] }), { openingHours, now: NOW }).errors;
  const closed = (time: string) => ({ periods: [{ end: `สนามปิด ${time} น. เลือกเวลาจบไม่เกินเวลานี้` }] });

  it("AC-GS-003-7: no period ends after the court closes", () => {
    expect(endAt("10:00–22:00", "22:30")).toEqual(closed("22:00"));
    expect(endAt("10:00–22:00", "24:00")).toEqual(closed("22:00"));
    expect(endAt("10:00–22:00", "22:00")).toEqual({});
    expect(endAt("08:00–24:00", "24:00")).toEqual({});
    const both = checkGroup(form({ periods: [period("19:00", "20:00"), period("20:00", "22:30")] }), { openingHours: "10:00–22:00" });
    expect(both.errors).toEqual({ periods: [{}, ...closed("22:00").periods] });
  });

  it("AC-GS-003-8: uses the closing time of the chosen day", () => {
    const hours = "จ.-ศ. 10:00–23:00, ส.-อา. 09:00–22:00";
    expect(endAt(hours, "23:00", "2027-01-09")).toEqual(closed("22:00"));
    expect(endAt(hours, "23:00", "2027-01-08")).toEqual({});
  });

  it("AC-GS-003-12: no period starts before the court opens on that day", () => {
    const startAt = (openingHours: string | null, start: string, date = "2027-01-09") =>
      checkGroup(form({ date, periods: [period(start, "20:00")] }), { openingHours, now: NOW }).errors;
    const notOpen = (time: string) => ({ periods: [{ start: `สนามเปิด ${time} น. เลือกเวลาเริ่มตั้งแต่เวลานี้` }] });
    const hours = "จ.-ศ. 10:00–23:00, ส.-อา. 09:00–22:00";
    expect(startAt(hours, "08:30")).toEqual(notOpen("09:00"));
    expect(startAt(hours, "09:00")).toEqual({});
    expect(startAt(hours, "09:30", "2027-01-08")).toEqual(notOpen("10:00"));
    expect(startAt(hours, "10:00", "2027-01-08")).toEqual({});
    expect(startAt(null, "00:00")).toEqual({});
    expect(startAt("โทรสอบถาม", "00:00")).toEqual({});
    const second = checkGroup(form({ periods: [period("19:00", "20:00"), period("06:00", "07:00")] }), { openingHours: hours });
    expect(second.errors).toEqual({ periods: [{}, ...notOpen("09:00").periods] });
  });

  it("AC-GS-003-11: a day on which the court is closed", () => {
    const onlyDate = { date: "สนามปิดในวันที่เลือก เลือกวันอื่น" };
    expect(endAt("จ.-ศ. 10:00–23:00", "20:00", "2027-01-09")).toEqual(onlyDate);
    expect(endAt("จ.-ศ. 10:00–23:00", "24:00", "2027-01-09")).toEqual(onlyDate); // no closing time to compare with
    expect(endAt("จ.-ศ. 10:00–23:00", "20:00", "2027-01-08")).toEqual({});
  });

  it("AC-GS-003-9: no limit without readable opening hours", () => {
    expect(endAt(null, "24:00")).toEqual({});
    expect(endAt("โทรสอบถาม", "24:00")).toEqual({});
  });

  it.each([["1", "ต้องรับอย่างน้อย 2 คน รวมคุณ"], ["0", "ต้องรับอย่างน้อย 2 คน รวมคุณ"], ["-5", "ต้องรับอย่างน้อย 2 คน รวมคุณ"], ["2.5", "ต้องรับอย่างน้อย 2 คน รวมคุณ"],
    ["2", undefined], ["100", undefined], ["101", "ได้ไม่เกิน 100 คน"], ["5000", "ได้ไม่เกิน 100 คน"]])(
    "AC-GS-003-5 and 025-5: %s people", (capacity, message) => {
      expect(periodErrors(period("19:00", "20:00", "3", capacity))?.[0].capacity).toBe(message);
    });

  it.each([["", false], ["0", false], ["1.5", false], ["x", false], ["1", true]])("AC-GS-025-6: %j courts", (courts, fine) => {
    expect(periodErrors(period("19:00", "20:00", courts))?.[0].courts).toBe(fine ? undefined : "ต้องมีอย่างน้อย 1 คอร์ท");
  });

  it("AC-GS-003-6: 60 letters, counting vowels, tone marks and spaces", () => {
    expect(errorsOf({ name: "ก๊".repeat(20) })).toEqual({});
    expect(errorsOf({ name: "ก๊".repeat(30) + "ก" }).name).toBe("ชื่อก๊วนยาวได้ไม่เกิน 60 ตัว");
    expect(errorsOf({ name: "🏸".repeat(60) })).toEqual({});
    expect(errorsOf({ name: "ก".repeat(60) + " " }).name).toBe("ชื่อก๊วนยาวได้ไม่เกิน 60 ตัว");
  });

  it.each([["", true], ["0", true], ["150", true], ["99.50", true], ["-1", false], ["abc", false], ["1e3", false], ["999999", true], ["1000000", false]])(
    "AC-GS-004-2, 3 and 5: a fee of %j", (fee, fine) => {
      expect(errorsOf({ fee }).fee).toBe(fine ? undefined : "ใส่เป็นตัวเลขตั้งแต่ 0 บาทขึ้นไป");
    });

  it("AC-GS-004-4: a level comes from the list", () => {
    expect(errorsOf({ skill: "โปร" }).skill).toBeTruthy();
    expect(errorsOf({ skill: "ทุกระดับ" })).toEqual({});
  });

  it("refuses a contact that is too long", () => {
    expect(errorsOf({ contact: "x".repeat(200) })).toEqual({});
    expect(errorsOf({ contact: "x".repeat(201) }).contact).toBeTruthy();
  });

  it("does not trust the shape of what is sent", () => {
    for (const bad of [null, 5, "x", [], {}, { periods: [null, 5] }, form({ date: "2027-02-30" }), form({ courtId: "1; drop" }), form({ periods: [] })]) {
      const { group, errors } = checkGroup(bad, { now: NOW });
      expect(group).toBeUndefined();
      expect(Object.keys(errors).length).toBeGreaterThan(0);
    }
    expect(checkGroup(form({ periods: Array(5000).fill(period("19:00", "20:00", "1", "2")) }), { now: NOW }).errors.periods!.length).toBe(51);
  });
});

describe("periods", () => {
  it("AC-GS-025-1: names the period it overlaps with", () => {
    expect(periodErrors(period("19:00", "20:00"), period("19:30", "21:00"))).toEqual([{}, { overlap: "เวลาซ้อนกับช่วง 19:00–20:00 น." }]);
    expect(periodErrors(period("19:00", "22:00"), period("20:00", "21:00"))?.[1].overlap).toBeTruthy();
    expect(periodErrors(period("19:00", "20:00"), period("19:00", "20:00"))?.[1].overlap).toBeTruthy();
  });

  it("AC-GS-025-2 and 024-5: may touch, and are sorted by time", () => {
    const { group } = checkGroup(form({ periods: [period("20:00", "22:00", "7", "40"), period("19:00", "20:00")] }), { now: NOW });
    expect(group!.periods.map((p) => p.start)).toEqual(["19:00", "20:00"]);
  });

  it("AC-GS-025-3 and 4: at most 100 places together", () => {
    const two = (a: string, b: string) => errorsOf({ periods: [period("19:00", "20:00", "3", a), period("20:00", "22:00", "3", b)] });
    expect(two("60", "60")).toEqual({ total: "รวมทุกช่วงได้ไม่เกิน 100 ที่ ตอนนี้ 120 ที่" });
    expect(two("41", "60")).toEqual({ total: "รวมทุกช่วงได้ไม่เกิน 100 ที่ ตอนนี้ 101 ที่" });
    expect(two("40", "60")).toEqual({});
    expect(two("20", "60")).toEqual({}); // AC-GS-024-7
  });

  it("AC-GS-024-4: finds breaks, in any order", () => {
    expect(breaksOf([period("20:30", "22:00"), period("19:00", "20:00")])).toEqual(["20:00–20:30"]);
    expect(breaksOf([period("19:00", "20:00"), period("20:00", "22:00")])).toEqual([]);
    expect(breaksOf([period("19:00", "20:00"), period("", "")])).toEqual([]);
  });

  it("AC-GS-024-3: a new period starts when the last one ends", () => {
    expect(nextPeriod([period("19:00", "20:00")])).toEqual({ start: "20:00", end: "21:00", courts: "", capacity: "" });
    expect(nextPeriod([period("22:00", "23:30")])).toEqual({ start: "23:30", end: "", courts: "", capacity: "" });
    expect(nextPeriod([period("22:00", "23:00")]).end).toBe("24:00");
    expect(nextPeriod([period("22:00", "24:00")])).toEqual({ start: "", end: "", courts: "", capacity: "" });
    expect(nextPeriod([period("19:00", "")]).start).toBe("");
  });

  it("adds up what is typed so far", () => {
    expect(placesOf([period("", "", "", "20"), period("", "", "", ""), period("", "", "", "x")])).toBe(20);
  });
});

describe("days and times to choose", () => {
  it("starts on the next Saturday", () => {
    expect(emptyGroup("", NOW).date).toBe("2027-01-09");
    expect(emptyGroup("", new Date("2027-01-09T10:00:00+07:00")).date).toBe("2027-01-16");
  });
  it("has every half hour", () => {
    expect([TIMES.length, TIMES[0], TIMES[39], TIMES[47]]).toEqual([48, "00:00", "19:30", "23:30"]);
    expect(END_TIMES).toEqual([...TIMES, "24:00"]);
  });
  it("uses the day in Thailand and the Buddhist year", () => {
    expect(thaiToday(new Date("2027-01-04T17:30:00Z"))).toBe("2027-01-05");
    expect(addDays("2027-02-28", 1)).toBe("2027-03-01");
    expect(formatThaiDay("2027-01-09")).toBe("เสาร์ 9 ม.ค. 2570");
    expect(formatThaiDay("2027-01-14")).toBe("พฤหัส 14 ม.ค. 2570");
  });
});
