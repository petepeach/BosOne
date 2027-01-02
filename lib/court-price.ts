// The price of a court, in baht for one hour. It is kept as text in one of two forms:
// one price, "190" or "150–180", or a price for each time, "180 (ก่อน 17:00), 220 (หลัง 17:00)".
import { DAYS, plain, readDays, readTimes } from "./court-text";

export const MAX_TIMES = 6;
const MAX_BAHT = 99_999;
const MIDNIGHT = "24:00";

/** One price and its time, as in the form. Days are numbers, Monday is 0, and empty for every day. */
export type PriceRow = {
  price: string;
  firstDay: string;
  lastDay: string;
  kind: "before" | "after" | "between";
  from: string;
  to: string;
};
/** "old" keeps the text that is in the database, for a price in neither of the two forms. */
export type PriceInput = { kind: "one" | "times" | "old"; one: string; rows: PriceRow[] };
export type PriceErrorField = "price" | `price-${number}` | `time-${number}`;
type PriceErrors = Partial<Record<PriceErrorField, string>>;

export const emptyRow: PriceRow = { price: "", firstDay: "", lastDay: "", kind: "before", from: "", to: "" };
const noRows = [emptyRow, emptyRow];

/** "190" or "150–180", or null. */
function readAmount(text: string) {
  const numbers = plain(text).split(/ ?- ?/).map((part) => (/^(\d+|\d{1,3}(,\d{3})+)$/.test(part) ? Number(part.replaceAll(",", "")) : NaN));
  const [low, high] = numbers;
  if (numbers.length > 2 || !numbers.every((number) => number <= MAX_BAHT) || low >= high) return null;
  return numbers.join("–");
}

/** From and to, such as 00:00 and 17:00 for "before 17:00", or null when they are not times in the right order. */
function hoursOf({ kind, from, to }: PriceRow) {
  return readTimes(`${kind === "before" ? "00:00" : from}-${kind === "after" ? MIDNIGHT : to}`)?.split("–");
}

/** The days a row is for, or null when they are not days. */
function daysOf({ firstDay, lastDay }: PriceRow) {
  if (!firstDay) return [0, 1, 2, 3, 4, 5, 6];
  if (!/^[0-6]$/.test(firstDay) || !/^[0-6]?$/.test(lastDay)) return null;
  const days = [Number(firstDay)];
  while (lastDay && days.at(-1) !== Number(lastDay)) days.push((days.at(-1)! + 1) % 7);
  return days;
}

/** Such as "จ.-ศ. 09:00–17:00". Only for a row without errors. */
function whenOf(row: PriceRow) {
  const days = daysOf(row)!;
  const [from, to] = hoursOf(row)!;
  const time = { before: `ก่อน ${to}`, after: `หลัง ${from}`, between: `${from}–${to}` }[row.kind];
  if (days.length === 7) return time;
  return `${DAYS[days[0]]}${days.length > 1 ? `-${DAYS[days.at(-1)!]}` : ""} ${time}`;
}

function checkRows(rows: PriceRow[]) {
  const errors: PriceErrors = {};
  if (rows.length < 2) errors.price = 'ใส่อย่างน้อย 2 ช่วง ถ้ามีราคาเดียวให้เลือก "ราคาเดียว"';
  if (rows.length > MAX_TIMES) errors.price = `ใส่ได้ไม่เกิน ${MAX_TIMES} ช่วง`;
  rows.forEach((row, i) => {
    if (!row.price.trim()) errors[`price-${i}`] = "ใส่ราคา";
    else if (!readAmount(row.price)) errors[`price-${i}`] = WRONG_AMOUNT;
    const days = daysOf(row);
    const hours = hoursOf(row);
    if (!days) errors[`time-${i}`] = "เลือกวันใหม่";
    else if ((row.kind !== "after" && !row.to) || (row.kind !== "before" && !row.from)) errors[`time-${i}`] = "เลือกเวลา";
    else if (!hours) errors[`time-${i}`] = row.kind === "between" ? "เวลาจบต้องหลังเวลาเริ่ม" : "เลือกเวลาใหม่";
    else {
      const other = rows.slice(0, i).findIndex((before) => {
        const beforeHours = hoursOf(before);
        return beforeHours && daysOf(before)?.some((day) => days.includes(day)) && hours[0] < beforeHours[1] && beforeHours[0] < hours[1];
      });
      if (other >= 0) errors[`time-${i}`] = `เวลานี้ทับกับช่วงที่ ${other + 1}`;
    }
  });
  return errors;
}
const WRONG_AMOUNT = "ใส่ตัวเลข เช่น 190 หรือ 150–180";

/** The rows of a text with a price for each time, or null when it is in another form. */
function readRows(text: string) {
  const rows: PriceRow[] = [];
  for (const part of plain(text).split(/(?<=\)) ?, ?/)) {
    const [, price, days, side, time] = /^([\d,]+(?: ?- ?[\d,]+)?) ?\((\D*?) ?(ก่อน|หลัง)? ?(\d[^()]*)\)$/.exec(part) ?? [];
    if (!time) return null;
    const ends = days ? readDays(days) : undefined;
    if (ends === null) return null;
    const hours = readTimes(side === "ก่อน" ? `00:00-${time}` : side === "หลัง" ? `${time}-${MIDNIGHT}` : time)?.split("–");
    if (!hours) return null;
    rows.push({
      price: readAmount(price) ?? "",
      firstDay: ends ? String(ends[0]) : "",
      lastDay: ends && ends[1] !== ends[0] ? String(ends[1]) : "",
      kind: side === "ก่อน" ? "before" : side === "หลัง" ? "after" : "between",
      from: side === "ก่อน" ? "" : hours[0],
      to: side === "หลัง" ? "" : hours[1],
    });
  }
  return Object.keys(checkRows(rows)).length ? null : rows;
}

/** Each time with its price, or null when the price is not in that form. */
export const priceTimes = (price: string | null) =>
  (price && readRows(price)?.map((row) => ({ when: whenOf(row), price: row.price }))) || null;

/** True for one price, such as "190" or "150-200". Other text needs more room. */
export const isOnePrice = (price: string) => readAmount(price) !== null;

/** What the form starts with for the price in the database. */
export function priceInput(price: string | null): PriceInput {
  if (!price || isOnePrice(price)) return { kind: "one", one: price ?? "", rows: noRows };
  const rows = readRows(price);
  return rows ? { kind: "times", one: "", rows } : { kind: "old", one: "", rows: noRows };
}

/** The price part of the form travels as one text. This reads it again and trusts nothing in it. */
export function parsePriceInput(text: string): PriceInput {
  const words = (value: unknown) => (typeof value === "string" ? value.slice(0, 50) : "");
  let sent: Partial<Record<keyof PriceInput, unknown>> | null = null;
  try {
    sent = JSON.parse(text);
  } catch {}
  if (!sent || typeof sent !== "object") return { kind: "one", one: words(text), rows: noRows };
  const rows: unknown[] = Array.isArray(sent.rows) ? sent.rows.slice(0, MAX_TIMES + 1) : [];
  return {
    kind: sent.kind === "times" || sent.kind === "old" ? sent.kind : "one",
    one: words(sent.one),
    rows: rows.map((value) => {
      const row = (value ?? {}) as Partial<Record<keyof PriceRow, unknown>>;
      return {
        price: words(row.price), firstDay: words(row.firstDay), lastDay: words(row.lastDay), from: words(row.from), to: words(row.to),
        kind: row.kind === "after" || row.kind === "between" ? row.kind : "before",
      };
    }),
  };
}

/** The text to keep. `old` is the price that is in the database now. */
export function checkPrice({ kind, one, rows }: PriceInput, old: string | null): { price: string | null; errors: PriceErrors } {
  if (kind === "old") return { price: old, errors: {} };
  if (kind === "one") {
    const price = one.trim() ? readAmount(one) : null;
    return { price, errors: one.trim() && !price ? { price: WRONG_AMOUNT } : {} };
  }
  const errors = checkRows(rows);
  if (Object.keys(errors).length) return { price: null, errors };
  return { price: rows.map((row) => `${readAmount(row.price)} (${whenOf(row)})`).join(", "), errors };
}
