import { describe, expect, it } from "vitest";
import { formatThaiDate, formatThaiTime } from "@/lib/thai-date";

describe("Thai date and time", () => {
  it("uses the Buddhist year and short Thai month", () => {
    expect(formatThaiDate("2026-12-03T05:00:00Z")).toBe("3 ธ.ค. 2569");
  });

  it("uses Thai time, so late evening in UTC is already the next day and year", () => {
    expect(formatThaiDate("2026-12-31T17:00:00Z")).toBe("1 ม.ค. 2570");
    expect(formatThaiDate("2026-12-31T16:59:59Z")).toBe("31 ธ.ค. 2569");
  });

  it("shows leap day", () => {
    expect(formatThaiDate("2028-02-29T00:00:00+07:00")).toBe("29 ก.พ. 2571");
  });

  it("uses a 24-hour clock, with midnight as 00:00", () => {
    expect(formatThaiTime("2026-12-31T11:30:00Z")).toBe("18:30");
    expect(formatThaiTime("2026-12-31T17:00:00Z")).toBe("00:00");
    expect(formatThaiTime("2026-12-31T02:05:00Z")).toBe("09:05");
  });

  it.each([null, undefined, "", "not a date"])("shows a fallback for %s", (value) => {
    expect(formatThaiDate(value)).toBe("ไม่มีข้อมูล");
    expect(formatThaiTime(value)).toBe("ไม่มีข้อมูล");
  });
});
