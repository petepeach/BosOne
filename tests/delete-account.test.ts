import { describe, expect, it } from "vitest";
import { groupEffects } from "@/lib/delete-account";
import { viewPeriods } from "@/lib/group-view";
import type { MyGroup } from "@/lib/my-groups";

const now = new Date("2027-01-09T19:30:00+07:00");
type Hour = { from: number; people?: number; cancelled?: boolean };
/** A group on this day, with periods of one hour. `mine` are the places of the periods this person is in. */
const group = (name: string, hours: Hour[], { mine = hours.map((_, i) => i), date = "2027-01-09", cancelled = false } = {}): MyGroup => ({
  group: {
    id: name, name, date, skill: null, fee: null, court: { id: 1, name: "court", district: "บางนา" },
    ...viewPeriods(date, hours.map((h, i) => ({
      id: `${name}${i}`, starts: `${h.from}:00:00`, ends: `${h.from + 1}:00:00`, courts: 1, people: h.people ?? 1, capacity: 40, cancelled: h.cancelled,
    })), now, cancelled),
  },
  mine: mine.map((i) => `${name}${i}`), removed: [],
});
const effects = (organized: MyGroup[], joined: MyGroup[] = [], hasContact = false) => groupEffects({ organized, joined, hasContact });
const TELL = "BOS ยังไม่ส่งแจ้งเตือน กรุณาบอกคนในก๊วนก่อนลบบัญชี";

describe("what deleting an account does to groups", () => {
  it("says nothing to someone without groups, or whose groups are all over, running or cancelled", () => {
    expect(effects([])).toEqual([]);
    const done = [group("a", [{ from: 17 }]), group("b", [{ from: 19 }]), group("c", [{ from: 21 }], { cancelled: true }), group("d", [{ from: 19 }, { from: 21, cancelled: true }])];
    expect(effects(done, done)).toEqual([]);
  });

  it("AC-LG-014-1 and 013: counts the groups that will be cancelled, and asks to tell the people", () => {
    const later = (name: string) => group(name, [{ from: 20, people: 5 }, { from: 21 }]);
    expect(effects([later("a")])).toEqual(["ก๊วนที่คุณจัด 1 ก๊วนจะถูกยกเลิก", TELL]);
    expect(effects([later("a"), later("b"), group("old", [{ from: 17 }])])[0]).toBe("ก๊วนที่คุณจัด 2 ก๊วนจะถูกยกเลิก");
  });

  it("AC-LG-014-10: names a group that has begun, with every period that is left", () => {
    expect(effects([group("ก๊วนเย็นวันเสาร์", [{ from: 19, people: 20 }, { from: 20, people: 27 }])])).toEqual([
      "ก๊วนเย็นวันเสาร์เริ่มแล้ว ช่วง 20:00–21:00 น. ที่ยังไม่เริ่มจะถูกยกเลิก มีคนอื่น 26 คนลงช่วงนี้", TELL,
    ]);
    const many = effects([
      group("ก", [{ from: 19 }, { from: 20, people: 3 }, { from: 21, cancelled: true }, { from: 22 }]), group("ข", [{ from: 18 }, { from: 21, people: 2 }]), group("ค", [{ from: 21 }]),
    ]);
    expect(many).toEqual([
      "ก๊วนที่คุณจัด 1 ก๊วนจะถูกยกเลิก",
      "กเริ่มแล้ว ช่วง 20:00–21:00 น. ที่ยังไม่เริ่มจะถูกยกเลิก มีคนอื่น 2 คนลงช่วงนี้ ช่วง 22:00–23:00 น. ที่ยังไม่เริ่มจะถูกยกเลิก ไม่มีคนอื่นลงช่วงนี้",
      "ขเริ่มแล้ว ช่วง 21:00–22:00 น. ที่ยังไม่เริ่มจะถูกยกเลิก มีคนอื่น 1 คนลงช่วงนี้",
      TELL,
    ]);
  });

  it("AC-LG-014-11: mentions the contact only when there is one", () => {
    expect(effects([], [], true)).toEqual(["คนในก๊วนจะไม่เห็นช่องทางติดต่อของคุณอีก"]);
  });

  it("AC-LG-014-12: counts only their own places in periods that have not started", () => {
    const joined = [
      group("a", [{ from: 19 }, { from: 20 }, { from: 21 }], { mine: [0, 1] }), group("b", [{ from: 20 }]),
      group("c", [{ from: 20, cancelled: true }, { from: 21 }], { mine: [0] }), group("d", [{ from: 20 }], { cancelled: true }),
    ];
    expect(effects([], joined)).toEqual(["ชื่อของคุณจะออกจากช่วงที่ยังไม่เริ่ม 2 ช่วง"]);
  });
});
