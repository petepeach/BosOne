// How text about a court is read: one kind of digits and dashes, days of the week and times.

/** One kind of digits, spaces and dashes, whatever keyboard or web page the text came from. */
export const plain = (text: string) =>
  text.normalize("NFKC")
    .replace(/[๐-๙]/g, (digit) => String(digit.charCodeAt(0) - 0x0e50))
    .replace(/[\u200b-\u200d\u2060\ufeff]/g, "")
    .replace(/[‐‑‒–—―−]/g, "-")
    .replace(/\s+/g, " ")
    .trim();

/** Monday is 0. */
export const DAYS = ["จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส.", "อา."];
export const DAY_NAMES = ["จันทร์", "อังคาร", "พุธ", "พฤหัสบดี", "ศุกร์", "เสาร์", "อาทิตย์"];
const dayNumber = (text: string) => {
  const name = text.replace(/^วัน/, "");
  const number = DAY_NAMES.indexOf(name === "พฤหัส" ? "พฤหัสบดี" : name);
  return number >= 0 ? number : DAYS.indexOf(name.endsWith(".") ? name : `${name}.`);
};

/** The first and the last day of "จ.-ศ." or "วันพุธ", or null. Takes what `plain` gives. */
export function readDays(text: string): [first: number, last: number] | null {
  const ends = text.split(/ ?(?:-|ถึง) ?/).map(dayNumber);
  return ends.length > 2 || ends.includes(-1) ? null : [ends[0], ends.at(-1)!];
}

/** 09:00–23:00, or null. It must close later on the same day, at 24:00 at the latest. */
export function readTimes(text: string) {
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
