export const NO_DATA = "ไม่มีข้อมูล";

type DateInput = Date | string | number | null | undefined;

// The calendar and time zone are fixed, so the server and every phone show the same thing.
const dateFormat = new Intl.DateTimeFormat("th-TH-u-ca-buddhist-nu-latn", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Bangkok",
});
const timeFormat = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZone: "Asia/Bangkok",
});

function toDate(value: DateInput) {
  if (value === null || value === undefined || value === "") return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** 3 ธ.ค. 2569 */
export function formatThaiDate(value: DateInput) {
  const date = toDate(value);
  if (!date) return NO_DATA;
  const part = Object.fromEntries(dateFormat.formatToParts(date).map((p) => [p.type, p.value]));
  return `${part.day} ${part.month} ${part.year}`;
}

/** The day it is now in Thailand, such as 2027-01-09. */
export const thaiToday = (now = new Date()) => new Date(now.getTime() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);

/** 18:30 */
export function formatThaiTime(value: DateInput) {
  const date = toDate(value);
  return date ? timeFormat.format(date) : NO_DATA;
}
