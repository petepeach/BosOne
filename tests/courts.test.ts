import { describe, expect, it } from "vitest";
import {
  callLink, countByDistrict, courtId, isShortPrice, mapEmbed, mapLink, pictureOf, recommend, sortByName, type Court, type CourtDetails,
} from "@/lib/courts";

let id = 0;
const court = (name: string, extra: Partial<Court> = {}): Court => ({
  id: ++id, name, district: "บางนา", address: "test", openingHours: "09:00–21:00", price: "150", checkedOn: "2026-12-01",
  latitude: null, longitude: null, ...extra,
});
const names = (courts: Court[]) => courts.map((c) => c.name);

describe("court list", () => {
  it("sorts names the Thai way, where a leading vowel comes after its consonant, then English names", () => {
    const list = ["แบดดี", "ขอนแก่น", "เกมแบด", "บ้านแบด", "Badminton A", "กขค"].map((name) => court(name));
    expect(names(sortByName(list))).toEqual(["กขค", "เกมแบด", "ขอนแก่น", "บ้านแบด", "แบดดี", "Badminton A"]);
    expect(list[0].name).toBe("แบดดี");
  });

  it("counts courts in each district", () => {
    const counts = countByDistrict([court("a"), court("b"), court("c", { district: "สาทร" })]);
    expect(Object.fromEntries(counts)).toEqual({ บางนา: 2, สาทร: 1 });
  });

  it("always gives a court the same picture, one of five", () => {
    const one = court("a", { id: 12 });
    expect(pictureOf(one)).toBe("/courts/2.svg");
    expect(pictureOf(one)).toBe(pictureOf({ ...one, name: "b" }));
  });

  it.each([["190", true], ["150-200", true], ["1,200", true], ["180 (ก่อน 17:00), 220 (หลัง 17:00)", false]])(
    "price %s is short: %s", (price, short) => expect(isShortPrice(price)).toBe(short),
  );
});

describe("recommended courts", () => {
  const districts = ["บางนา", "สาทร", "ดุสิต", "จตุจักร", "วัฒนา", "พระนคร"];

  it("takes complete courts, last checked first, one for each district, five at most", () => {
    const list = districts.flatMap((district, i) => [
      court(`${district} old`, { district, checkedOn: `2026-11-0${i + 1}` }),
      court(`${district} new`, { district, checkedOn: `2026-12-0${i + 1}` }),
    ]);
    expect(names(recommend(list))).toEqual(["พระนคร new", "วัฒนา new", "จตุจักร new", "ดุสิต new", "สาทร new"]);
  });

  it("prefers a complete court over a newer one without price or hours", () => {
    const list = [
      court("no price", { price: null, checkedOn: "2026-12-31" }),
      court("no hours", { openingHours: null, checkedOn: "2026-12-30" }),
      court("complete", { checkedOn: "2026-01-01" }),
    ];
    expect(names(recommend(list, 1))).toEqual(["complete"]);
  });

  it("fills up with the courts checked last when there are too few", () => {
    const list = [
      court("first", { checkedOn: "2026-12-10" }),
      court("same district, older", { checkedOn: "2026-12-01" }),
      court("no price", { price: null, checkedOn: "2026-12-20" }),
      court("other", { district: "สาทร", checkedOn: "2026-12-05" }),
    ];
    expect(names(recommend(list))).toEqual(["first", "other", "no price", "same district, older"]);
  });

  it("gives nothing when there are no courts", () => expect(recommend([])).toEqual([]));
});

describe("one court", () => {
  it.each([["1", 1], ["120", 120], ["0", null], ["-1", null], ["01", null], ["1.5", null], ["1e3", null], ["", null], ["1 or 1=1", null], ["9".repeat(16), null]])(
    "address %s is court %s", (text, id) => expect(courtId(text)).toBe(id),
  );

  it.each([
    ["02-000-0001", "tel:020000001"],
    ["081 000 0001", "tel:0810000001"],
    ["(02) 000-0001 ต่อ 12", "tel:020000001"],
    ["02-000-0001-2", "tel:020000001"],
    ["02-000-0001, 081-000-0001", "tel:020000001"],
    ["2 สาขา: 081-000-0001", "tel:0810000001"],
    ["+66 2 000 0001", "tel:+6620000001"],
    ["1234", "tel:1234"],
    ["ทักไลน์", null],
    [null, null],
  ])("phone %s calls %s", (phone, link) => expect(callLink(phone)).toBe(link));

  const details = (extra: Partial<CourtDetails>): CourtDetails => ({ ...court("a"), phone: null, latitude: null, longitude: null, ...extra });
  const query = (link: string) => new URL(link).searchParams.get("query");

  it("opens the map at the position, also when a number is 0", () => {
    expect(query(mapLink(details({ latitude: 13.77, longitude: 100.64 })))).toBe("13.77,100.64");
    expect(query(mapLink(details({ latitude: 0, longitude: 0 })))).toBe("0,0");
  });

  it("searches the map for the address when there is no position", () => {
    expect(query(mapLink(details({ address: "1/2 ซ.ก&ข #3" })))).toBe("1/2 ซ.ก&ข #3 เขตบางนา กรุงเทพฯ");
  });

  it("shows the same place in the window", () => {
    const at = new URL(mapEmbed(details({ latitude: 0, longitude: 100.64 }), "a&b"));
    expect([at.origin + at.pathname, at.searchParams.get("q"), at.searchParams.get("key")]).toEqual(["https://www.google.com/maps/embed/v1/place", "0,100.64", "a&b"]);
    const search = new URL(mapEmbed(details({ address: "1/2 ซ.ก&ข #3" }), "k"));
    expect([search.pathname, search.searchParams.get("q")]).toEqual(["/maps/embed/v1/search", "1/2 ซ.ก&ข #3 เขตบางนา กรุงเทพฯ"]);
  });
});
