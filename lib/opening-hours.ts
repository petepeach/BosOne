// Reads the free text about when a court is open, such as "จ.-ศ. 10:00–23:00, ส.-อา. 09:00–22:00".

/** Sunday is 0, as in Date. Longer names first, so "อา" is not read as "อ". */
const DAYS: [name: string, day: number][] = [
  ["อาทิตย์", 0], ["อา", 0], ["จันทร์", 1], ["จ", 1], ["อังคาร", 2], ["อ", 2], ["พุธ", 3],
  ["พฤหัสบดี", 4], ["พฤหัส", 4], ["พฤ", 4], ["พ", 3], ["ศุกร์", 5], ["ศ", 5], ["เสาร์", 6], ["ส", 6],
];
const dayNumber = new Map(DAYS);
const DAY = `(?:วัน)?(?:${DAYS.map(([name]) => name).join("|")})\\.?`;
const TO = "(?:-|ถึง)";
const DAY_LIST = `${DAY}(?:\\s*(?:${TO}|,|และ|&)?\\s*${DAY})*`;
const TIME = "((?:[01]?\\d|2[0-3])[:.][0-5]\\d|24[:.]00)(?:\\s*น\\.?)?";
const PART = new RegExp(`\\s*(?:(ทุกวัน|${DAY_LIST})\\s*:?\\s*)?${TIME}\\s*${TO}\\s*${TIME}\\s*(?:,|;|/|และ|\\n|$)`, "y");

function daysIn(list: string) {
  const days = new Set<number>();
  let last: number | undefined;
  let range = false;
  for (const [token, name] of list.matchAll(new RegExp(`(${DAYS.map(([n]) => n).join("|")})|${TO}`, "g"))) {
    if (!name) {
      range = token !== "";
      continue;
    }
    const day = dayNumber.get(name)!;
    if (range && last !== undefined) for (let d = last; d !== day; d = (d + 1) % 7) days.add(d);
    days.add(day);
    last = day;
    range = false;
  }
  return days;
}
const clock = (time: string) => time.replace(".", ":").padStart(5, "0");

/** The text is clear, and the court does not open on this day. */
export const CLOSED = "closed";

/**
 * When the court closes on a day such as 2027-01-09: "22:00", or "24:00" when it is open until midnight or later.
 * CLOSED when the text gives hours for other days only. Null when nothing is known: no text, or text in another form.
 */
export function closingTime(openingHours: string | null | undefined, date: string): string | typeof CLOSED | null {
  const text = (openingHours ?? "").replace(/[–—−]/g, "-").trim();
  const weekday = new Date(date).getUTCDay();
  const everyDay: string[] = [];
  const thisDay: string[] = [];
  let understood = false;
  PART.lastIndex = 0;
  while (PART.lastIndex < text.length) {
    const part = PART.exec(text);
    if (!part) return null; // Half understood is not understood
    understood = true;
    const [, days, from, to] = part;
    const closes = clock(to) <= clock(from) ? "24:00" : clock(to);
    if (!days || days === "ทุกวัน") everyDay.push(closes);
    else if (daysIn(days).has(weekday)) thisDay.push(closes);
  }
  return (thisDay.length ? thisDay : everyDay).sort().at(-1) ?? (understood ? CLOSED : null);
}

/**
 * The latest time a period may end at this court on this day, or CLOSED.
 * A court whose hours are not known has no limit of its own. To change that rule, change it here.
 */
export const latestEnd = (openingHours: string | null | undefined, date: string) => closingTime(openingHours, date) ?? "24:00";
