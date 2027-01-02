import { describe, expect, it } from "vitest";
import { checkPrice, emptyRow, isOnePrice, parsePriceInput, priceInput, priceTimes, type PriceInput, type PriceRow } from "@/lib/court-price";

const row = (extra: Partial<PriceRow>): PriceRow => ({ ...emptyRow, price: "180", ...extra });
const before = row({ to: "17:00" });
const after = row({ price: "220", kind: "after", from: "17:00" });
const times = (...rows: PriceRow[]): PriceInput => ({ kind: "times", one: "", rows });
const one = (text: string): PriceInput => ({ kind: "one", one: text, rows: [] });
/** Opens what is kept in the form and saves it unchanged. */
const again = (text: string) => checkPrice(parsePriceInput(JSON.stringify(priceInput(text))), text);

describe("one price", () => {
  it.each([
    ["190", "190"], [" ๑๙๐ ", "190"], ["150-180", "150–180"], ["150 – 180", "150–180"], ["1,200", "1200"], ["0", "0"], ["", null], ["  ", null],
  ])("%s is kept as %s", (typed, price) => expect(checkPrice(one(typed), null)).toEqual({ price, errors: {} }));

  it.each(["ฟรี", "180 บาท", "-5", "150-", "180-150", "180-180", "1-2-3", "190.50", "1,20", "100000", "180 (ก่อน 17:00)"])(
    "%s is refused", (typed) => expect(checkPrice(one(typed), null)).toEqual({ price: null, errors: { price: "ใส่ตัวเลข เช่น 190 หรือ 150–180" } }),
  );
});

describe("a price for each time", () => {
  it.each([
    "180 (ก่อน 17:00), 220 (หลัง 17:00)",
    "150–180 (09:00–17:00), 220 (17:00–24:00)",
    "180 (จ.-ศ. 09:00–17:00), 220 (จ.-ศ. 17:00–23:00), 220 (ส.-อา. 09:00–23:00)",
    "180 (พ. 09:00–17:00), 220 (ศ.-จ. 09:00–17:00)",
    "180 (จ. ก่อน 17:15), 220 (จ. หลัง 17:15)",
  ])("%s stays the same when it is opened and saved", (text) => {
    expect(priceInput(text).kind).toBe("times");
    expect(again(text)).toEqual({ price: text, errors: {} });
  });

  it("is made from the fields of the form", () => {
    expect(checkPrice(times(before, after), null).price).toBe("180 (ก่อน 17:00), 220 (หลัง 17:00)");
    const weekday = row({ firstDay: "0", lastDay: "4", kind: "between", from: "09:00", to: "17:00" });
    expect(checkPrice(times(weekday, { ...weekday, firstDay: "6", lastDay: "" }), null).price).toBe("180 (จ.-ศ. 09:00–17:00), 180 (อา. 09:00–17:00)");
    expect(checkPrice(times({ ...before, firstDay: "0", lastDay: "6" }, after), null).price).toBe("180 (ก่อน 17:00), 220 (หลัง 17:00)");
  });

  it("gives each time with its price", () => {
    expect(priceTimes("180 (จ.-ศ. ก่อน 17:00), 220-250 (ส.-อา. 9.00-23.00)")).toEqual([
      { when: "จ.-ศ. ก่อน 17:00", price: "180" }, { when: "ส.-อา. 09:00–23:00", price: "220–250" },
    ]);
    for (const other of [null, "", "190", "180 (ก่อน 17:00)"]) expect(priceTimes(other)).toBeNull();
  });

  it.each<[string, PriceRow[], object]>([
    ["one time only", [before], { price: expect.stringContaining("อย่างน้อย 2 ช่วง") }],
    ["too many", Array.from({ length: 7 }, (_, i) => row({ kind: "between", from: `0${i}:00`, to: `0${i + 1}:00` })), { price: "ใส่ได้ไม่เกิน 6 ช่วง" }],
    ["nothing filled in", [emptyRow, emptyRow], { "price-0": "ใส่ราคา", "price-1": "ใส่ราคา", "time-0": "เลือกเวลา", "time-1": "เลือกเวลา" }],
    ["a wrong price", [before, { ...after, price: "x" }], { "price-1": "ใส่ตัวเลข เช่น 190 หรือ 150–180" }],
    ["the end before the start", [before, row({ kind: "between", from: "20:00", to: "18:00" })], { "time-1": "เวลาจบต้องหลังเวลาเริ่ม" }],
    ["two prices at one time", [before, row({ kind: "between", from: "16:30", to: "20:00" })], { "time-1": "เวลานี้ทับกับช่วงที่ 1" }],
    ["two prices on one day", [row({ firstDay: "0", lastDay: "4", to: "17:00" }), row({ firstDay: "4", lastDay: "6", to: "12:00" })], { "time-1": "เวลานี้ทับกับช่วงที่ 1" }],
    ["a time that does not exist", [before, { ...after, from: "24:00" }], { "time-1": "เลือกเวลาใหม่" }],
    ["text in place of a time", [before, { ...after, from: "17:00), 1 (x" }], { "time-1": "เลือกเวลาใหม่" }],
    ["a day that does not exist", [before, { ...after, firstDay: "7" }], { "time-1": "เลือกวันใหม่" }],
  ])("refuses %s", (_, rows, errors) => expect(checkPrice(times(...rows), "190")).toEqual({ price: null, errors }));

  it("takes the same hours on different days", () => {
    expect(checkPrice(times({ ...before, firstDay: "0", lastDay: "4" }, { ...before, firstDay: "5", lastDay: "6" }), null).errors).toEqual({});
  });
});

it.each([
  "เริ่มต้น 180 บาท", "180 (ก่อน 17:00)", "180 ก่อน 17:00, 220 หลัง 17:00", "180 (เช้า), 220 (เย็น)", "150.50",
  "180 (ก่อน 18:00), 220 (หลัง 17:00)", "180 (ก่อน 17:00), 220 (หลัง 17:00) โทรถาม", "1".repeat(300),
])("AC-CS-012-11: %s is never lost", (text) => {
  expect(isOnePrice(text)).toBe(false);
  expect(priceTimes(text)).toBeNull();
  expect(priceInput(text).kind).toBe("old");
  expect(again(text)).toEqual({ price: text, errors: {} });
});

it("trusts nothing that the form sends", () => {
  for (const sent of ["", "190", "null", "[]", "{", '{"kind":"x"}', '{"kind":"times","rows":[null,1,"x",{"price":{}}]}', '{"kind":"times","rows":{"length":9}}']) {
    expect(() => checkPrice(parsePriceInput(sent), null), sent).not.toThrow();
  }
  expect(checkPrice(parsePriceInput("190"), null).price).toBe("190");
  expect(checkPrice(parsePriceInput('{"kind":"old","one":"ข้อความใหม่"}'), null).price).toBeNull();
  expect(parsePriceInput(JSON.stringify(times(...Array(5000).fill(before)))).rows).toHaveLength(7);
});
