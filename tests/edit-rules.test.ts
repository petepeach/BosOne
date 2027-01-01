import { describe, expect, it } from "vitest";
import { askText, canCancel, canEdit, editForm, savedGroup } from "@/lib/edit-rules";
import { viewPeriods, type GroupView } from "@/lib/group-view";

const view = (time: string, cancelled: number[] = [], whole = false): GroupView => ({
  id: "g", name: "ก๊วน", date: "2027-01-09", skill: null, fee: 0, court: { id: 7, name: "court", district: "บางนา" },
  ...viewPeriods("2027-01-09", [19, 20, 22].map((h, i) => ({
    id: `p${i}`, starts: `${h}:00:00`, ends: `${h + 1}:00:00`, courts: 2, people: 3, capacity: 10, cancelled: cancelled.includes(i),
  })), new Date(`2027-01-09T${time}:00+07:00`), whole),
});

describe("what the organizer can still change", () => {
  it("AC-GS-019-6, 020-5 and 021-1: everything, then only later periods, then nothing", () => {
    const can = (group: GroupView) => [canEdit(group), canCancel(group)];
    expect(can(view("18:59"))).toEqual([true, true]);
    expect(can(view("19:00"))).toEqual([true, false]);
    expect(can(view("21:30"))).toEqual([true, false]);
    expect(can(view("22:00"))).toEqual([false, false]);
    expect(can(view("12:00", [], true))).toEqual([false, false]);
    expect(can(view("19:30", [0]))).toEqual([true, true]); // the one that would have started was cancelled
  });

  it("fills the form with how it is now, without cancelled periods", () => {
    const form = editForm(view("19:30", [1]), "LINE: x");
    expect(form).toMatchObject({ name: "ก๊วน", courtId: "7", date: "2027-01-09", skill: "", fee: "0", contact: "LINE: x" });
    expect(form.periods).toEqual([
      { id: "p0", start: "19:00", end: "20:00", courts: "2", capacity: "10" }, { id: "p2", start: "22:00", end: "23:00", courts: "2", capacity: "10" },
    ]);
    expect(savedGroup(view("19:30", [1])).periods.map((p) => [p.id, p.started])).toEqual([["p0", true], ["p2", false]]);
  });

  it("AC-GS-030-3: the question names the period and how many people are in it", () => {
    const one = { id: "a", time: "19:00–20:00", people: 2 };
    expect(askText([one])).toEqual({
      title: "ลบช่วง 19:00–20:00 น.?", detail: "มี 2 คนลงช่วงนี้ ทุกคนจะหลุดออก เปิดกลับไม่ได้ และ BOS ยังไม่ส่งแจ้งเตือน",
    });
    expect(askText([one, { id: "b", time: "20:00–21:00", people: 1 }]).detail).toContain("2 คนลงช่วง 19:00–20:00 น. และ 1 คนลงช่วง 20:00–21:00 น.");
  });
});
