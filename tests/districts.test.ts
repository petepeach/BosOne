import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DISTRICTS, isDistrict, searchDistricts } from "@/lib/districts";

describe("districts", () => {
  it("has 50 different districts in Thai alphabetical order", () => {
    expect(new Set(DISTRICTS).size).toBe(50);
    expect([...DISTRICTS].sort(new Intl.Collator("th").compare)).toEqual(DISTRICTS);
  });

  it("has the same districts as the database", () => {
    const sql = readFileSync("supabase/migrations/20261231160000_courts.sql", "utf8");
    const block = sql.match(/insert into public\.districts \(name\) values([^;]+);/)![1];
    expect([...block.matchAll(/\('([^']+)'\)/g)].map((m) => m[1])).toEqual(DISTRICTS);
  });

  it("finds part of a name, with or without the word เขต", () => {
    const bang = DISTRICTS.filter((name) => name.includes("บาง"));
    expect(bang.length).toBeGreaterThan(5);
    expect(searchDistricts("บาง")).toEqual(bang);
    expect(searchDistricts(" เขตบาง ")).toEqual(bang);
    expect(searchDistricts("เขต บางนา")).toEqual(["บางนา"]);
  });

  it.each(["", "   ", "เขต"])("shows all 50 for %j", (text) => expect(searchDistricts(text)).toHaveLength(50));
  it.each(["เชียงใหม่", "xyz", ".*", "บาง นา"])("finds nothing for %j", (text) => expect(searchDistricts(text)).toEqual([]));

  it("accepts only real names from an address", () => {
    expect(isDistrict("บางนา")).toBe(true);
    for (const wrong of [null, undefined, "", "เขตบางนา", "toString"]) expect(isDistrict(wrong)).toBe(false);
  });
});
