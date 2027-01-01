import { expect, it } from "vitest";
import type { PeriodView } from "@/lib/group-view";
import { backTo, checkGuest, notAddedText, reasonWhy, removeQuestion, sameName } from "@/lib/manage-rules";

it("AC-GS-014-2, 014-4 and 029-2: a typed name", () => {
  for (const empty of ["", "   ", "\u200b", "\n\t", undefined, null, 5]) expect(checkGuest(empty, ["p"]).errors).toEqual({ name: "ใส่ชื่อที่ใช้เรียก" });
  expect(checkGuest("  พี่ก้อง ", ["p"])).toEqual({ name: "พี่ก้อง" });
  // Vowels and tone marks count, and so do spaces inside
  expect(checkGuest("ก้".repeat(15), ["p"]).errors).toBeUndefined();
  expect(checkGuest("ก้".repeat(15) + "ก", ["p"]).errors).toEqual({ name: "ชื่อยาวได้ไม่เกิน 30 ตัว" });
  expect(checkGuest(`${"ก".repeat(15)} ${"ก".repeat(15)}`, ["p"]).errors).toEqual({ name: "ชื่อยาวได้ไม่เกิน 30 ตัว" });
  expect(checkGuest("😀".repeat(30), ["p"]).errors).toBeUndefined(); // the database counts the same way
  expect(checkGuest("", []).errors).toEqual({ name: "ใส่ชื่อที่ใช้เรียก", periods: "เลือกอย่างน้อย 1 ช่วง" });
});

it("AC-GS-014-3: the same name, whatever the spaces and capitals", () => {
  expect(sameName("Mind  A", " mind a ")).toBe(true);
  expect(sameName("มายด์", "มายด")).toBe(false);
});

it("AC-GS-015-1, 015-6 and 029-4: the question", () => {
  expect(removeQuestion({ name: "มายด์", guest: false }, false)).toEqual({ title: "นำมายด์ออกจากก๊วน?", detail: "มายด์จะเข้าร่วมเองอีกไม่ได้ จนกว่าคุณจะเพิ่มกลับ" });
  expect(removeQuestion({ name: "มายด์", guest: false }, true)).toEqual({ title: "นำมายด์ออกจากช่วงไหน?", detail: "มายด์จะเข้าร่วมก๊วนนี้เองอีกไม่ได้ จนกว่าคุณจะเพิ่มกลับ" });
  expect(removeQuestion({ name: "มายด์", guest: false }, false, true).detail).toBe("มายด์จะเข้าร่วมเองอีกไม่ได้ จนกว่าคนจัดหรือผู้ดูแลระบบจะเพิ่มกลับ");
  for (const several of [false, true]) expect(removeQuestion({ name: "มายด์", guest: true }, several).detail).toBe("คุณเพิ่มกลับได้ภายหลัง");
});

it("AC-GS-017-1, 017-2, 029-3 and 029-7: why not", () => {
  const no = (reason: "full" | "started") => ({ starts: "19:00:00", ends: "20:00:00", reason });
  expect(notAddedText([no("full")], false)).toBe("มีคนเข้าร่วมก่อนพอดี ก๊วนเต็มแล้ว");
  expect(notAddedText([no("started")], false)).toBe("ก๊วนนี้เริ่มแล้ว แก้ไขไม่ได้");
  expect(notAddedText([no("full")], true)).toBe("ช่วง 19:00–20:00 น. เต็มก่อนพอดี ยังไม่ได้เพิ่มช่วงไหน");
  expect(reasonWhy("full", false)).toBe("ก๊วนเต็มแล้ว นำคนออกหรือเพิ่มจำนวนสูงสุดก่อน");
  expect(reasonWhy("full", true)).toBe("ช่วงนี้เต็มแล้ว นำคนออกหรือเพิ่มจำนวนสูงสุดก่อน");
  expect(reasonWhy("started", true)).toBe("ช่วงนี้เริ่มแล้ว แก้ไขไม่ได้");
});

it("AC-GS-016-2 and 029-6: back only where there is room, before the start, and where they are not", () => {
  const period = (id: string, state: PeriodView["state"]) => ({ id, state }) as PeriodView;
  const periods = [period("a", "started"), period("b", "full"), period("c", "open"), period("d", "open")];
  expect(backTo(periods, { inPeriods: ["d"] }).map((p) => p.id)).toEqual(["c"]);
});
