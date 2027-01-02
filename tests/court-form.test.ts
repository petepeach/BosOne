import { describe, expect, it } from "vitest";
import { checkCourt, readHours, readPhone, readPosition, type CourtInput } from "@/lib/court-form";
import type { PriceInput } from "@/lib/court-price";

const NO_PRICE: PriceInput = { kind: "one", one: "", rows: [] };
const TODAY = "2027-01-09";
const input = (extra: Partial<CourtInput> = {}): CourtInput => ({
  name: "สนามทดสอบ", district: "บางกะปิ", address: "1 ถ.ทดสอบ", phone: "", openingHours: "", price: NO_PRICE, position: "",
  checkedOn: { day: "9", month: "1", year: "2027" }, ...extra,
});
const errors = (extra: Partial<CourtInput>) => checkCourt(input(extra), TODAY).errors;

describe("phone", () => {
  it.each([
    ["02-000-0001", "02-000-0001"],
    ["020000001", "02-000-0001"],
    ["02 000 0001", "02-000-0001"],
    ["(02) 000.0001", "02-000-0001"],
    ["+66 (0) 2 000 0001", "02-000-0001"],
    ["+6620000001", "02-000-0001"],
    ["0066 2 000 0001", "02-000-0001"],
    ["๐๒-๐๐๐-๐๐๐๑", "02-000-0001"],
    ["02–000–0001", "02-000-0001"],
    ["0800000001", "080-000-0001"],
    ["+66 80 000 0001", "080-000-0001"],
    ["66-80-000-0001", "080-000-0001"],
    ["๐๖๑ ๐๐๐ ๐๐๐๑", "061-000-0001"],
    ["０９０-０００-０００１", "090-000-0001"],
  ])("%s becomes %s", (typed, kept) => expect(readPhone(typed)).toBe(kept));

  it.each([
    "02-000-000", "02-000-00011", "080-000-000", "080-000-00011", "053-000-000", "1234", "0", "ไม่มี", "+1 202 000 0001",
    "02-000-0001, 02-000-0002", "02-000-0001 ต่อ 5", "02-000-0001-2", "โทร 02-000-0001", "-", "+66",
  ])("%s is refused", (typed) => expect(readPhone(typed)).toBeNull());
});

describe("opening hours", () => {
  it.each([
    ["09:00–23:00", "09:00–23:00"],
    ["9:00-23:00", "09:00–23:00"],
    ["9.00 - 23.00 น.", "09:00–23:00"],
    ["09:00 น. ถึง 23:00 น.", "09:00–23:00"],
    ["๐๙:๐๐–๒๓:๐๐", "09:00–23:00"],
    ["08:00–24:00", "08:00–24:00"],
    ["08:00-00:00", "08:00–24:00"],
    ["00:00-24:00", "00:00–24:00"],
    ["ทุกวัน 10:00-22:30", "10:00–22:30"],
    ["จ.-อา. 10:00-22:00", "10:00–22:00"],
    ["จ.-ศ. 10:00–23:00, ส.-อา. 09:00–22:00", "จ.-ศ. 10:00–23:00, ส.-อา. 09:00–22:00"],
    ["จ-ศ 10:00-23:00,ส-อา 09:00-22:00", "จ.-ศ. 10:00–23:00, ส.-อา. 09:00–22:00"],
    ["วันจันทร์ - วันศุกร์ 10.00-23.00 ; เสาร์ ถึง อาทิตย์ 9.00-22.00", "จ.-ศ. 10:00–23:00, ส.-อา. 09:00–22:00"],
    ["ส.-อา. 09:00-22:00, จ.-ศ. 10:00-23:00", "จ.-ศ. 10:00–23:00, ส.-อา. 09:00–22:00"],
    ["พฤ. 10:00-20:00, พ. 10:00-21:00", "พ. 10:00–21:00, พฤ. 10:00–20:00"],
    ["ส.-จ. 09:00-22:00", "จ. 09:00–22:00, ส.-อา. 09:00–22:00"],
    ["อ.-อา. 10:00-22:00", "อ.-อา. 10:00–22:00"], // closed on Monday
    ["จ.-ศ. 10:00-22:00, ส.-อา. 10:00-22:00", "10:00–22:00"],
  ])("%s becomes %s", (typed, kept) => {
    expect(readHours(typed)).toBe(kept);
    expect(readHours(kept)).toBe(kept);
  });

  it.each([
    "เปิดทุกวัน", "09:00", "9-23", "23:00-09:00", "18:00-02:00", "09:00-09:00", "09:00-24:30", "09:00-25:00", "09:60-10:00",
    "24:00-24:00", "จ.-ศ. 10:00-23:00, ศ.-อา. 09:00-22:00", "10:00-14:00, 16:00-22:00", "จ.-พุ. 10:00-22:00",
    "จ.-พ.-ศ. 10:00-22:00", "จ.-ศ. 10:00-22:00,", "10:00-22:00 หยุดวันพุธ", "-",
  ])("%s is refused", (typed) => expect(readHours(typed)).toBeNull());
});

it("reads a position copied from a map", () => {
  expect(readPosition("13.7300, 100.6300")).toEqual({ latitude: 13.73, longitude: 100.63 });
  expect(readPosition("(13.73,100.63)")).toEqual({ latitude: 13.73, longitude: 100.63 });
  expect(readPosition("๑๓.๗๓ ๑๐๐.๖๓")).toEqual({ latitude: 13.73, longitude: 100.63 });
  for (const wrong of ["13.73", "100.63, 13.73", "13.73, 190", "a, b", "13.73, 100.63, 5", "13.73,"]) {
    expect(readPosition(wrong), wrong).toBeNull();
  }
});

describe("the whole form", () => {
  it("AC-CS-012-5: needs only the four fields, and leaves the rest empty", () => {
    expect(checkCourt(input({ name: "  สนาม   ทดสอบ ", phone: "  " }), TODAY)).toEqual({
      errors: {},
      values: {
        name: "สนาม ทดสอบ", district: "บางกะปิ", address: "1 ถ.ทดสอบ", checkedOn: "2027-01-09",
        phone: null, openingHours: null, price: null, latitude: null, longitude: null,
      },
    });
  });

  it("AC-CS-012-2: names every required field that is empty", () => {
    expect(errors({ name: " ", district: "", address: "\n", checkedOn: { day: "", month: "", year: "" } })).toEqual({
      name: "ใส่ชื่อสนาม", district: "เลือกเขต", address: "ใส่ที่อยู่", checkedOn: "ใส่วันที่ตรวจข้อมูล",
    });
    expect(errors({ district: "เชียงใหม่" })).toEqual({ district: "เลือกเขต" });
    expect(errors({ checkedOn: { day: "9", month: "", year: "2027" } })).toEqual({ checkedOn: "ใส่วันที่ตรวจข้อมูล" });
  });

  it("AC-CS-012-3: takes today but not tomorrow, and only days that exist", () => {
    const on = (day: string, month: string, year: string) => errors({ checkedOn: { day, month, year } }).checkedOn;
    expect(on("9", "1", "2027")).toBeUndefined();
    expect(on("29", "2", "2024")).toBeUndefined();
    expect(on("10", "1", "2027")).toBe("ใส่วันนี้หรือวันก่อนหน้า");
    expect(on("31", "2", "2026")).toBe("ไม่มีวันที่นี้ เลือกใหม่");
    expect(on("x", "1", "2026")).toBe("ไม่มีวันที่นี้ เลือกใหม่");
  });

  it("does not take optional fields that it cannot read, or text that is far too long", () => {
    expect(Object.keys(errors({ phone: "1", openingHours: "1", position: "1" })).sort()).toEqual(["openingHours", "phone", "position"]);
    expect(Object.keys(errors({ name: "ก".repeat(201), address: "ก".repeat(501) })).sort()).toEqual(["address", "name"]);
    expect(errors({ name: "ก".repeat(200) })).toEqual({});
  });

  it("checks the price with the rest, and keeps an old one only as it is in the database", () => {
    expect(errors({ name: "", price: { ...NO_PRICE, one: "x" } })).toEqual({ name: "ใส่ชื่อสนาม", price: "ใส่ตัวเลข เช่น 190 หรือ 150–180" });
    const old = input({ price: { ...NO_PRICE, kind: "old", one: "ไม่ใช่ข้อความนี้" } });
    expect(checkCourt(old, TODAY, "โทรถามราคา").values.price).toBe("โทรถามราคา");
  });
});
