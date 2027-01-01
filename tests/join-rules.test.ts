import { describe, expect, it } from "vitest";
import type { PeriodView } from "@/lib/group-view";
import { choices, chosenFrom, chosenInAddress, periodText, refusedText } from "@/lib/join-rules";

const period = (id: string, state: PeriodView["state"], time = "19:00–20:00"): PeriodView =>
  ({ id, state, time, courts: 1, people: 1, capacity: 2, free: state === "open" ? 1 : 0 });
const offer = (periods: PeriodView[], mine: string[] = []) => choices({ periods }, mine).offer;
const refused = (starts: string, ends: string, reason: "full" | "started") => ({ starts: `${starts}:00`, ends: `${ends}:00`, reason });

describe("what a person can do", () => {
  it("AC-GS-009-1, 010-1, 010-2 and 010-4: one period", () => {
    expect(offer([period("a", "open")])).toBe("join");
    expect(offer([period("a", "full")])).toBe("full");
    expect(offer([period("a", "open")], ["a"])).toBe("leave");
    expect(offer([period("a", "full")], ["a"])).toBe("leave"); // in the group comes before full
    for (const state of ["started", "past"] as const) {
      expect(offer([period("a", state)])).toBe("started");
      expect(offer([period("a", state)], ["a"])).toBe("started"); // started comes before in the group
    }
  });

  it("AC-GS-027-3, 027-7 and 027-9: several periods", () => {
    expect(choices({ periods: [period("a", "full"), period("b", "open")] }, []).open.map((p) => p.id)).toEqual(["b"]);
    expect(choices({ periods: [period("a", "started"), period("b", "open")] }, []).open.map((p) => p.id)).toEqual(["b"]);
    const some = choices({ periods: [period("a", "open"), period("b", "open")] }, ["a"]);
    expect([some.offer, some.open.map((p) => p.id), some.leave.map((p) => p.id)]).toEqual(["join", ["b"], ["a"]]);
    expect(offer([period("a", "open"), period("b", "full")], ["a"])).toBeNull(); // only the button at the period itself
    expect(offer([period("a", "full"), period("b", "full")])).toBe("full");
  });

  it("AC-GS-028-3 and 028-4: a period that started cannot be left", () => {
    const { offer, leave } = choices({ periods: [period("a", "started"), period("b", "open")] }, ["a", "b"]);
    expect([offer, leave.map((p) => p.id)]).toEqual(["leave", ["b"]]);
  });
});

describe("words", () => {
  it("AC-GS-009-3 and 010-2: one period", () => {
    expect(refusedText([refused("19:00", "20:00", "full")], false)).toBe("มีคนเข้าร่วมก่อนพอดี ก๊วนเต็มแล้ว");
    expect(refusedText([refused("19:00", "20:00", "started")], false)).toBe("ก๊วนนี้เริ่มแล้ว เข้าร่วมไม่ได้");
  });
  it("AC-GS-027-6: names the periods that refused", () => {
    const [full, second, started] = [refused("19:00", "20:00", "full"), refused("20:00", "22:00", "full"), refused("18:00", "19:00", "started")];
    expect(refusedText([full], true)).toBe("ช่วง 19:00–20:00 น. เต็มก่อนพอดี ยังไม่ได้เข้าร่วมช่วงไหน");
    expect(refusedText([full, second], true)).toBe("ช่วง 19:00–20:00 น. และ 20:00–22:00 น. เต็มก่อนพอดี ยังไม่ได้เข้าร่วมช่วงไหน");
    expect(refusedText([started, full], true)).toBe("ช่วง 18:00–19:00 น. เริ่มแล้ว ช่วง 19:00–20:00 น. เต็มก่อนพอดี ยังไม่ได้เข้าร่วมช่วงไหน");
  });
  it("AC-GS-027-7: says which period has started, only when there are several", () => {
    expect(periodText(period("a", "started"), true)).toBe("ช่วงนี้เริ่มแล้ว");
    expect(periodText(period("a", "started"), false)).toBe("เริ่มแล้ว");
    expect(periodText(period("a", "full"), true)).toBe("เต็มแล้ว");
  });
});

it("AC-GS-027-11: the choice goes through an address and back, and nonsense chooses nothing", () => {
  const periods = [period("a", "open", "09:00–10:00"), period("b", "open", "10:30–12:00"), period("c", "open", "12:00–13:00")];
  expect(chosenInAddress([periods[0], periods[2]])).toBe("0900.1200");
  expect(chosenFrom(periods, "0900.1200")).toEqual(["a", "c"]);
  for (const value of [undefined, "", "all", "<script>", ["0900"], "9:00"]) expect(chosenFrom(periods, value)).toEqual([]);
});
