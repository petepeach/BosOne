import { expect, it } from "vitest";
import { CLOSED, hoursOn, playTimes } from "@/lib/opening-hours";

const FRIDAY = "2027-01-08", SATURDAY = "2027-01-09", SUNDAY = "2027-01-10", MONDAY = "2027-01-11", WEDNESDAY = "2027-01-13", THURSDAY = "2027-01-14";
const SPLIT = "จ.-ศ. 10:00–23:00, ส.-อา. 09:00–22:00";

it.each([
  ["09:00–23:00", SATURDAY, "09:00", "23:00"],
  ["08:00–24:00", SATURDAY, "08:00", "24:00"],
  ["8.00 - 22.30 น.", SATURDAY, "08:00", "22:30"],
  ["09:00 น. ถึง 21:00 น.", SATURDAY, "09:00", "21:00"],
  ["ทุกวัน 10:00-22:00", SATURDAY, "10:00", "22:00"],
  [SPLIT, MONDAY, "10:00", "23:00"],
  [SPLIT, FRIDAY, "10:00", "23:00"],
  [SPLIT, SATURDAY, "09:00", "22:00"],
  [SPLIT, SUNDAY, "09:00", "22:00"],
  ["จันทร์-ศุกร์ 10:00-23:00\nเสาร์-อาทิตย์ 09:00-22:00", SATURDAY, "09:00", "22:00"],
  ["ส.-จ. 09:00–20:00, อ.-ศ. 09:00–21:00", MONDAY, "09:00", "20:00"], // goes round the end of the week
  ["พ., พฤ. 09:00–20:00, ทุกวัน 09:00–21:00", THURSDAY, "09:00", "20:00"], // the day itself wins over every day
  ["พ. 09:00–20:00, พฤ. 09:00–21:00", WEDNESDAY, "09:00", "20:00"],
  ["พ. 09:00–20:00, พฤ. 09:00–21:00", THURSDAY, "09:00", "21:00"],
  ["09:00–12:00, 13:00–22:00", SATURDAY, "09:00", "22:00"],
  ["18:00–02:00", SATURDAY, "18:00", "24:00"], // open past midnight
  ["10:00–00:00", SATURDAY, "10:00", "24:00"],
])("%j on %s is open from %s to %s", (text, date, opens, closes) => {
  expect(hoursOn(text, date)).toEqual({ opens, closes });
});

it.each([null, undefined, "", "  ", "โทรสอบถาม", "เปิด 24 ชั่วโมง", "09:00", "09:00–25:00", "09:00–22:00 (หยุดวันพระ)", "จ.-ศ. 10:00–23:00, เสาร์โทรถาม"])(
  "AC-GS-003-9: %j cannot be read, so there is no limit", (text) => {
    expect(hoursOn(text, SATURDAY)).toBeNull();
    expect(playTimes(text, SATURDAY)).toEqual({ opens: "00:00", closes: "24:00" });
  });

it.each([
  ["จ.-ศ. 10:00–23:00", SATURDAY],
  ["จ.-ศ. 10:00–23:00", SUNDAY],
  ["อ.-อา. 10:00–22:00", MONDAY],
  ["จ. 09:00–22:00, ส.-อา. 09:00–22:00", WEDNESDAY],
])("AC-GS-003-11: %j is closed on %s", (text, date) => {
  expect(hoursOn(text, date)).toBe(CLOSED);
  expect(playTimes(text, date)).toBe(CLOSED);
});
