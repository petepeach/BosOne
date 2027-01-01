// The rules for what Admin types about a court. The database checks the phone, hours and date again.
import { isDistrict } from "./districts";

export type CourtField =
  | "name" | "district" | "address" | "checkedOn" | "phone" | "openingHours" | "price" | "position";
/** What was typed. checkedOn has the parts of the date, all empty when nothing was chosen. */
export type CourtInput = Record<Exclude<CourtField, "checkedOn">, string> & {
  checkedOn: { day: string; month: string; year: string };
};
export type CourtValues = {
  name: string;
  district: string;
  address: string;
  /** Such as 2026-12-03 */
  checkedOn: string;
  phone: string | null;
  openingHours: string | null;
  price: string | null;
  latitude: number | null;
  longitude: number | null;
};
export type CourtErrors = Partial<Record<CourtField, string>>;

const MAX = { name: 200, address: 500, price: 200 };

/** One kind of digits, spaces and dashes, whatever keyboard or web page the text came from. */
const plain = (text: string) =>
  text.normalize("NFKC")
    .replace(/[๐-๙]/g, (digit) => String(digit.charCodeAt(0) - 0x0e50))
    .replace(/[\u200b-\u200d\u2060\ufeff]/g, "")
    .replace(/[‐‑‒–—―−]/g, "-")
    .replace(/\s+/g, " ")
    .trim();

/** 02-xxx-xxxx for Bangkok, 0xx-xxx-xxxx for a mobile phone, or null when it is not one such number. */
export function readPhone(text: string) {
  const digits = plain(text).replace(/[\s().-]/g, "").replace(/^(\+|00)?660?(?=[1-9])/, "0");
  const parts = /^(02)(\d{3})(\d{4})$/.exec(digits) ?? /^(0[689]\d)(\d{3})(\d{4})$/.exec(digits);
  return parts && parts.slice(1).join("-");
}

const DAYS = ["จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส.", "อา."];
const DAY_NAMES = ["จันทร์", "อังคาร", "พุธ", "พฤหัสบดี", "ศุกร์", "เสาร์", "อาทิตย์"];
const dayNumber = (text: string) => {
  const name = text.replace(/^วัน/, "");
  const number = DAY_NAMES.indexOf(name === "พฤหัส" ? "พฤหัสบดี" : name);
  return number >= 0 ? number : DAYS.indexOf(name.endsWith(".") ? name : `${name}.`);
};

/** 09:00–23:00, or null. It must close later on the same day, at 24:00 at the latest. */
function readTimes(text: string) {
  const found = /^(\d{1,2})[:.](\d{2})(?: ?น\.?)? ?(?:-|ถึง) ?(\d{1,2})[:.](\d{2})(?: ?น\.?)?$/.exec(text);
  if (!found) return null;
  const [openHour, openMinute, closeHour, closeMinute] = found.slice(1).map(Number);
  const open = openHour * 60 + openMinute;
  const close = closeHour * 60 + closeMinute || 24 * 60; // closing at 00:00 is midnight
  if (openMinute > 59 || closeMinute > 59 || open >= close || close > 24 * 60) return null;
  const clock = (time: number) =>
    `${String(Math.floor(time / 60)).padStart(2, "0")}:${String(time % 60).padStart(2, "0")}`;
  return `${clock(open)}–${clock(close)}`;
}

/**
 * The hours in the one form that the whole app can read, or null when they are not clear:
 * "09:00–23:00" for every day, or "จ.-ศ. 10:00–23:00, ส.-อา. 09:00–22:00". A day that is left out is closed.
 */
export function readHours(text: string) {
  const week: (string | undefined)[] = Array(7).fill(undefined);
  for (const part of plain(text).split(/ ?[,;] ?/)) {
    const [, days, times] = /^(\D*?) ?(\d.*)$/.exec(part) ?? [];
    const hours = times && readTimes(times);
    if (!hours) return null;
    let [first, last] = [0, 6];
    if (days && !/^(ทุกวัน|เปิดทุกวัน)$/.test(days)) {
      const ends = days.split(/ ?(?:-|ถึง) ?/).map(dayNumber);
      if (ends.length > 2 || ends.includes(-1)) return null;
      [first, last] = [ends[0], ends.at(-1)!];
    }
    for (let day = first; ; day = (day + 1) % 7) {
      if (week[day]) return null; // two answers for one day
      week[day] = hours;
      if (day === last) break;
    }
  }
  if (week.every((hours) => hours === week[0])) return week[0]!;
  const parts: string[] = [];
  for (let first = 0, last = 0; first < 7; first = last + 1) {
    last = first;
    while (last < 6 && week[last + 1] === week[first]) last++;
    if (week[first]) parts.push(`${DAYS[first]}${last > first ? `-${DAYS[last]}` : ""} ${week[first]}`);
  }
  return parts.join(", ");
}

/** "13.73, 100.63" as it is copied from a map, or null. */
export function readPosition(text: string) {
  const found = /^\(?(-?\d{1,3}(?:\.\d+)?)(?: ?, ?| )(-?\d{1,3}(?:\.\d+)?)\)?$/.exec(plain(text));
  if (!found) return null;
  const [latitude, longitude] = [Number(found[1]), Number(found[2])];
  return Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180 ? { latitude, longitude } : null;
}

/** The day such as 2026-12-03, or null when there is no such day. */
function readDate({ day, month, year }: CourtInput["checkedOn"]) {
  if (!/^\d{1,2}$/.test(day) || !/^\d{1,2}$/.test(month) || !/^\d{4}$/.test(year)) return null;
  const text = `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
  const date = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(text) ? text : null;
}

/** Checks everything at once. `today` is the day it is now in Thailand. Use the values only when there are no errors. */
export function checkCourt(input: CourtInput, today: string): { values: CourtValues; errors: CourtErrors } {
  const errors: CourtErrors = {};
  const text = (field: keyof typeof MAX, missing?: string) => {
    const value = input[field].replace(/\s+/g, " ").trim();
    if (!value && missing) errors[field] = missing;
    if (value.length > MAX[field]) errors[field] = `ยาวได้ไม่เกิน ${MAX[field]} ตัว`;
    return value;
  };
  /** An optional field: nothing typed is fine, something that cannot be read is not. */
  const optional = <T,>(field: "phone" | "openingHours" | "position", read: (text: string) => T | null, wrong: string) => {
    if (!input[field].trim()) return null;
    const value = read(input[field]);
    if (value === null) errors[field] = wrong;
    return value;
  };

  const name = text("name", "ใส่ชื่อสนาม");
  const address = text("address", "ใส่ที่อยู่");
  if (!isDistrict(input.district)) errors.district = "เลือกเขต";

  const checkedOn = readDate(input.checkedOn);
  const { day, month, year } = input.checkedOn;
  if (!day || !month || !year) errors.checkedOn = "ใส่วันที่ตรวจข้อมูล";
  else if (!checkedOn) errors.checkedOn = "ไม่มีวันที่นี้ เลือกใหม่";
  else if (checkedOn > today) errors.checkedOn = "ใส่วันนี้หรือวันก่อนหน้า";

  const position = optional("position", readPosition, "ใส่ 2 ตัวเลขจากแผนที่ เช่น 13.7300, 100.6300");
  return {
    errors,
    values: {
      name,
      district: input.district,
      address,
      checkedOn: checkedOn ?? "",
      phone: optional("phone", readPhone, "ใส่เบอร์เดียว เช่น 02-000-0000 หรือ 080-000-0000"),
      openingHours: optional(
        "openingHours", readHours,
        "ใส่เวลาเช่น 09:00–23:00 หรือ จ.-ศ. 10:00–23:00, ส.-อา. 09:00–22:00 ถ้าปิดเที่ยงคืนใส่ 24:00",
      ),
      price: text("price") || null,
      latitude: position?.latitude ?? null,
      longitude: position?.longitude ?? null,
    },
  };
}
