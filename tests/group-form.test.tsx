import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CreateResult } from "@/app/group-actions";
import { GroupForm } from "@/components/groups/group-form";
import { JUST_STARTED, MAIN_FIXED, noMessages, type EditResult } from "@/lib/edit-rules";
import { emptyGroup, type GroupInput } from "@/lib/group-rules";
import { PERIOD_LOCKED } from "@/lib/manage-rules";

const replace = vi.fn();
vi.mock("next/navigation", async (original) => ({ ...(await original<object>()), useRouter: () => ({ replace }) }));

Element.prototype.scrollIntoView = vi.fn(); // jsdom has none
const create = vi.fn<(id: string, input: GroupInput) => Promise<CreateResult>>();
const courts = [{ id: 1, name: "สนามหนึ่ง", district: "บางนา", openingHours: "10:00–22:00" }, { id: 2, name: "สนามสอง", district: "สาทร", openingHours: null },
  { id: 3, name: "สนามสาม", district: "สาทร", openingHours: "จ.-ศ. 10:00–23:00" }];
const open = (courtId = "1", owner = "me") =>
  render(<GroupForm courts={courts} owner={owner} today="2027-01-05" start={emptyGroup(courtId, new Date("2027-01-05T12:00:00+07:00"))} create={create} />);

// Direct lookups: searching by role is slow with hundreds of times and days to choose from.
const box = (period: number) => document.querySelector<HTMLElement>(`[role="group"][aria-label="ช่วงที่ ${period}"]`)!;
const field = (label: string, period?: number) =>
  (period ? within(box(period)) : screen).getByLabelText(label) as HTMLInputElement;
const type = (label: string, value: string, period?: number) => fireEvent.change(field(label, period), { target: { value } });
const button = (name: string) =>
  [...document.querySelectorAll("button")].find((b) => (b.getAttribute("aria-label") ?? b.textContent!.trim()) === name)!;
const press = (name: string) => act(async () => void fireEvent.click(button(name)));
const said = (label: string, period?: number) => {
  const ids = field(label, period).getAttribute("aria-describedby")?.split(" ") ?? [];
  return ids.map((id) => document.getElementById(id)!.textContent).join(" ");
};
function fillOne() {
  type("ชื่อก๊วน", "ก๊วนทดสอบ");
  type("จำนวนคอร์ท", "3");
  type("รับได้กี่คน", "20");
}

beforeEach(() => {
  create.mockResolvedValue({ next: "/groups/x/manage?created=1" });
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  sessionStorage.clear();
});

it("is off until the page is ready, so an early press cannot lose or show what was typed", () => {
  const html = renderToString(
    <GroupForm courts={courts} owner="me" today="2027-01-05" start={emptyGroup("1", new Date("2027-01-05T12:00:00+07:00"))} create={create} />,
  );
  expect(html).toMatch(/<fieldset[^>]* disabled=""/);
  open();
  expect(document.querySelector("fieldset")!.disabled).toBe(false);
});

describe("one period", () => {
  it("AC-GS-024-2: has one set of fields and no period number, and can be created", async () => {
    open();
    expect(screen.queryByText(/ช่วงที่/)).toBeNull();
    expect(screen.queryByText(/จาก 100 ที่/)).toBeNull();
    fillOne();
    await press("สร้างก๊วน");
    expect(create).toHaveBeenCalledTimes(1);
    expect(create.mock.calls[0][0]).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(create.mock.calls[0][1]).toEqual({
      name: "ก๊วนทดสอบ", courtId: "1", date: "2027-01-09", skill: "", fee: "", contact: "",
      periods: [{ start: "19:00", end: "20:00", courts: "3", capacity: "20" }],
    });
    expect(replace).toHaveBeenCalledWith("/groups/x/manage?created=1");
  });

  it("AC-GS-003-1 and 2: shows every problem, moves to the first and keeps the rest", async () => {
    open("");
    type("ช่องทางติดต่อ", "LINE: test");
    await press("สร้างก๊วน");
    expect(create).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(field("ชื่อก๊วน"));
    expect(said("ชื่อก๊วน")).toBe("ใส่ชื่อก๊วน");
    expect(said("สนาม")).toContain("เลือกสนาม");
    expect(said("จำนวนคอร์ท")).toBe("ต้องมีอย่างน้อย 1 คอร์ท");
    expect(said("รับได้กี่คน")).toBe("ต้องรับอย่างน้อย 2 คน รวมคุณ");
    expect(field("ช่องทางติดต่อ").value).toBe("LINE: test");
    type("ชื่อก๊วน", "ก๊วน");
    expect(said("ชื่อก๊วน")).toBe("");
  });

  it("AC-GS-003-7 and 9: shows when the court closes, and only the end can be 24:00", async () => {
    open();
    fillOne();
    type("เวลาจบ", "22:30");
    await press("สร้างก๊วน");
    expect(create).not.toHaveBeenCalled();
    expect(said("เวลาจบ")).toBe("สนามปิด 22:00 น. เลือกเวลาจบไม่เกินเวลานี้");
    expect(document.activeElement).toBe(field("เวลาจบ"));
    type("เวลาจบ", "24:00");
    type("สนาม", "2"); // no opening hours
    expect(said("เวลาจบ")).toBe("");
    await press("สร้างก๊วน");
    expect(create.mock.calls[0][1].periods[0].end).toBe("24:00");
    expect(field("เวลาเริ่ม").querySelectorAll("option").length).toBe(49);
    expect(field("เวลาจบ").querySelectorAll("option").length).toBe(50);
  });

  it("AC-GS-003-13: days from today to 60 days ahead, and times every 30 minutes", () => {
    open();
    const days = [...field("วันที่").querySelectorAll("option")].map((o) => o.value).filter(Boolean);
    expect([days.length, days[0], days.at(-1)]).toEqual([61, "2027-01-05", "2027-03-06"]);
    const times = [...field("เวลาเริ่ม").querySelectorAll("option")].map((o) => o.textContent);
    expect(times.slice(1, 4)).toEqual(["00:00", "00:30", "01:00"]);
  });

  it("AC-GS-003-12: shows under the start when the court opens", async () => {
    open();
    fillOne();
    type("เวลาเริ่ม", "09:30");
    await press("สร้างก๊วน");
    expect(create).not.toHaveBeenCalled();
    expect(said("เวลาเริ่ม")).toBe("สนามเปิด 10:00 น. เลือกเวลาเริ่มตั้งแต่เวลานี้");
    expect(document.activeElement).toBe(field("เวลาเริ่ม"));
    type("เวลาเริ่ม", "10:00");
    expect(said("เวลาเริ่ม")).toBe("");
  });

  it("AC-GS-003-11: says under the day that the court is closed", async () => {
    open("3");
    fillOne();
    await press("สร้างก๊วน");
    expect(create).not.toHaveBeenCalled();
    expect(said("วันที่")).toBe("สนามปิดในวันที่เลือก เลือกวันอื่น");
    expect(document.activeElement).toBe(field("วันที่"));
    type("วันที่", "2027-01-08");
    expect(said("วันที่")).toBe("");
    await press("สร้างก๊วน");
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("AC-GS-004-4 and 005-4: the levels, and who sees the contact", () => {
    open();
    const levels = [...field("ระดับฝีมือ").querySelectorAll("option")].map((o) => o.textContent);
    expect(levels).toEqual(["ไม่ระบุ", "มือใหม่", "พอเล่นได้", "กลาง", "เก่ง", "ทุกระดับ"]);
    expect(said("ช่องทางติดต่อ")).toBe("เห็นเฉพาะคนในก๊วนและผู้ดูแลระบบ");
  });
});

describe("more periods", () => {
  it("AC-GS-024-1, 3 and 7: adds a period, and shows the places together", async () => {
    open();
    fillOne();
    await press("เพิ่มช่วงเวลา");
    expect(field("เวลาเริ่ม", 2).value).toBe("20:00");
    expect(document.activeElement).toBe(field("เวลาเริ่ม", 2));
    type("จำนวนคอร์ท", "7", 2);
    type("รับได้กี่คน", "40", 2);
    expect(screen.getByText("รวมทุกช่วง 60 จาก 100 ที่")).toBeTruthy();
    type("รับได้กี่คน", "60", 2);
    expect(screen.getByText("รวมทุกช่วง 80 จาก 100 ที่")).toBeTruthy();
  });

  it("AC-GS-024-4: shows a break and still creates", async () => {
    open();
    fillOne();
    await press("เพิ่มช่วงเวลา");
    type("เวลาเริ่ม", "20:30", 2);
    type("เวลาจบ", "22:00", 2);
    type("จำนวนคอร์ท", "1", 2);
    type("รับได้กี่คน", "2", 2);
    expect(screen.getByText("มีช่วงพัก 20:00–20:30 น.")).toBeTruthy();
    await press("สร้างก๊วน");
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("AC-GS-025-1 and 3: shows an overlap in its period, and too many places under the total", async () => {
    open();
    fillOne();
    type("รับได้กี่คน", "60");
    await press("เพิ่มช่วงเวลา");
    type("เวลาเริ่ม", "19:30", 2);
    type("จำนวนคอร์ท", "1", 2);
    type("รับได้กี่คน", "60", 2);
    await press("สร้างก๊วน");
    expect(create).not.toHaveBeenCalled();
    expect(within(box(2)).getByText("เวลาซ้อนกับช่วง 19:00–20:00 น.")).toBeTruthy();
    expect(screen.getByText("รวมทุกช่วงได้ไม่เกิน 100 ที่ ตอนนี้ 120 ที่")).toBeTruthy();
    expect(document.activeElement!.textContent).toBe("เวลาซ้อนกับช่วง 19:00–20:00 น.");
  });

  it("AC-GS-024-6: removing one goes back to a single set and keeps the other's values", async () => {
    open();
    fillOne();
    await press("เพิ่มช่วงเวลา");
    type("จำนวนคอร์ท", "7", 2);
    type("รับได้กี่คน", "40", 2);
    await press("ลบช่วงนี้ ช่วงที่ 1");
    expect(screen.queryByText(/ช่วงที่/)).toBeNull();
    expect([field("เวลาเริ่ม").value, field("จำนวนคอร์ท").value, field("รับได้กี่คน").value]).toEqual(["20:00", "7", "40"]);
    expect(field("ชื่อก๊วน").value).toBe("ก๊วนทดสอบ");
  });
});

describe("sending", () => {
  it("AC-GS-001-5: a lost connection keeps the form, and trying again sends the same request", async () => {
    create.mockRejectedValueOnce(new Error("offline"));
    open();
    fillOne();
    await press("สร้างก๊วน");
    expect(document.querySelector("[role=alert]")!.textContent).toBe("สร้างก๊วนไม่สำเร็จ ลองอีกครั้ง");
    expect(field("ชื่อก๊วน").value).toBe("ก๊วนทดสอบ");
    await press("สร้างก๊วน");
    expect(create.mock.calls[1]).toEqual(create.mock.calls[0]);
    expect(replace).toHaveBeenCalledTimes(1);
  });

  it("AC-GS-001-5: a change after a lost connection is sent with the same request", async () => {
    create.mockRejectedValueOnce(new Error("offline"));
    open();
    fillOne();
    await press("สร้างก๊วน");
    type("ชื่อก๊วน", "ชื่อใหม่");
    await press("สร้างก๊วน");
    expect(create.mock.calls[1]).toEqual([create.mock.calls[0][0], { ...create.mock.calls[0][1], name: "ชื่อใหม่" }]);
  });

  it("AC-CS-016-3: cannot be pressed twice while saving", async () => {
    let answer!: (result: CreateResult) => void;
    create.mockReturnValue(new Promise((done) => (answer = done)));
    open();
    fillOne();
    await press("สร้างก๊วน");
    await press("กำลังบันทึก");
    expect(create).toHaveBeenCalledTimes(1);
    await act(async () => answer({ message: "x" }));
    expect(button("สร้างก๊วน").getAttribute("aria-disabled")).toBe("false");
  });

  it("AC-GS-003-3: shows what only the server knows, until something changes", async () => {
    create.mockResolvedValue({ errors: { periods: [{ start: "เวลาเริ่มต้องยังไม่ผ่านไป" }] } });
    open();
    fillOne();
    await press("สร้างก๊วน");
    expect(said("เวลาเริ่ม")).toBe("เวลาเริ่มต้องยังไม่ผ่านไป");
    expect(document.activeElement).toBe(field("เวลาเริ่ม"));
    type("เวลาเริ่ม", "19:30");
    expect(said("เวลาเริ่ม")).toBe("");
  });

  it("keeps the form when the person must log in again, once", async () => {
    create.mockResolvedValueOnce({ next: "/login", keep: true });
    const first = open();
    fillOne();
    await press("เพิ่มช่วงเวลา");
    type("จำนวนคอร์ท", "7", 2);
    type("รับได้กี่คน", "40", 2);
    await press("สร้างก๊วน");
    expect(replace).toHaveBeenCalledWith("/login");
    first.unmount();
    const second = open("2");
    expect([field("ชื่อก๊วน").value, field("สนาม").value, field("รับได้กี่คน", 2).value]).toEqual(["ก๊วนทดสอบ", "1", "40"]);
    await press("สร้างก๊วน");
    expect(create.mock.calls[1]).toEqual(create.mock.calls[0]);
    second.unmount();
    open("2");
    expect(field("ชื่อก๊วน").value).toBe("");
  });

  it("never shows the kept form to another person, and then forgets it", async () => {
    create.mockResolvedValueOnce({ next: "/login", keep: true });
    const first = open();
    fillOne();
    type("ช่องทางติดต่อ", "LINE: secret");
    await press("สร้างก๊วน");
    first.unmount();
    const other = open("1", "someone else");
    expect([field("ชื่อก๊วน").value, field("ช่องทางติดต่อ").value]).toEqual(["", ""]);
    expect(sessionStorage.length).toBe(0);
    other.unmount();
    open();
    expect(field("ชื่อก๊วน").value).toBe("");
  });
});

describe("changing a group", () => {
  const save = vi.fn<(id: string, seen: string | null, input: GroupInput, confirmed: string[]) => Promise<EditResult>>();
  const now: GroupInput = {
    name: "ก๊วนเดิม", courtId: "1", date: "2027-01-09", skill: "", fee: "", contact: "LINE: x",
    periods: [{ id: "a", start: "19:00", end: "20:00", courts: "1", capacity: "9" }, { id: "b", start: "20:00", end: "21:15", courts: "1", capacity: "9" }],
  };
  const edit = (started = false, managedFor: string | null = null) => render(
    <GroupForm courts={courts} owner="me" today="2027-01-05" start={now} edit={{
      groupId: "g", seen: "then", others: { a: 2, b: 0 }, save, managedFor,
      saved: { byAdmin: managedFor !== null, courtId: "1", date: "2027-01-09", periods: now.periods.map(({ id, start, end }, i) => ({ id: id!, start, end, started: started && !i })) },
    }} />,
  );
  const dialog = () => document.querySelector("dialog")!;
  beforeEach(() => {
    HTMLDialogElement.prototype.showModal = function () { this.open = true; };
    HTMLDialogElement.prototype.close = function () { this.open = false; };
    save.mockResolvedValue({ next: "/groups/g/manage?saved=1" });
  });

  it("AC-GS-019-1, 019-4 and 030-2: shows how it is now, and sends what was seen", async () => {
    edit();
    expect(screen.getByText(noMessages())).toBeTruthy();
    expect(field("เวลาจบ", 2).value).toBe("21:15"); // not a time of the list, but it was saved
    expect(box(1).textContent).toContain("มีคนอื่น 2 คนลงช่วงนี้แล้ว อย่าลืมบอกเขา");
    expect(box(2).textContent).not.toContain("มีคนอื่น");
    type("รับได้กี่คน", "12", 2);
    await press("บันทึก");
    expect(save).toHaveBeenCalledWith("g", "then", { ...now, periods: [now.periods[0], { ...now.periods[1], capacity: "12" }] }, []);
    expect(replace).toHaveBeenCalledWith("/groups/g/manage?saved=1");
  });

  it("AC-GS-018-9: speaks about the organizer when an Admin edits", async () => {
    edit(false, "ต้น");
    const page = document.body.textContent!;
    for (const text of ["กำลังแก้ก๊วนของ ต้น", noMessages(true), "คนจัดต้องจองสนามกับทางสนามเอง", "นับรวมคนจัดเป็น 1 คนในทุกช่วง"]) expect(page).toContain(text);
    expect(page).not.toContain("คุณ");
    type("รับได้กี่คน", "1", 2);
    await press("บันทึก");
    expect(screen.getByText("ต้องรับอย่างน้อย 2 คน รวมคนจัด")).toBeTruthy();
    expect(save).not.toHaveBeenCalled();
  });

  it("AC-GS-030-8: after the first start, only later periods and the optional part can change", async () => {
    edit(true);
    expect(screen.getByText(MAIN_FIXED)).toBeTruthy();
    for (const name of ["ชื่อก๊วน", "สนาม", "วันที่"]) expect(field(name).disabled).toBe(true);
    for (const name of ["เวลาเริ่ม", "เวลาจบ", "จำนวนคอร์ท", "รับได้กี่คน"]) expect([field(name, 1).disabled, field(name, 2).disabled]).toEqual([true, false]);
    expect(field("ช่องทางติดต่อ").disabled).toBe(false);
    expect(box(1).textContent).toContain(PERIOD_LOCKED);
    expect(button("ลบช่วงนี้ ช่วงที่ 1")).toBeUndefined();
    expect(button("ลบช่วงนี้ ช่วงที่ 2")).toBeTruthy();
  });

  it("AC-GS-030-3 to 030-5: asks before others lose their place; no puts the period back, yes sends it again", async () => {
    save.mockResolvedValueOnce({ ask: [{ id: "a", time: "19:00–20:00", people: 2 }] });
    edit();
    await press("ลบช่วงนี้ ช่วงที่ 1");
    await press("บันทึก");
    expect(dialog().open).toBe(true);
    expect(dialog().textContent).toContain("ลบช่วง 19:00–20:00 น.?");
    await press("ไม่ลบ");
    expect(dialog().open).toBe(false);
    expect([field("เวลาเริ่ม", 1).value, field("เวลาเริ่ม", 2).value]).toEqual(["19:00", "20:00"]);
    expect(save).toHaveBeenCalledTimes(1);

    save.mockResolvedValueOnce({ ask: [{ id: "a", time: "19:00–20:00", people: 2 }] });
    await press("ลบช่วงนี้ ช่วงที่ 1");
    await press("บันทึก");
    await press("ลบช่วง");
    expect(save).toHaveBeenLastCalledWith("g", "then", { ...now, periods: [now.periods[1]] }, ["a"]);
  });

  it("AC-GS-019-7: offers the newest version when this one is out of date", async () => {
    save.mockResolvedValueOnce({ message: JUST_STARTED, reload: true });
    edit();
    await press("บันทึก");
    expect(screen.getByText(JUST_STARTED)).toBeTruthy();
    expect(button("บันทึก")).toBeUndefined();
    expect(button("ดูข้อมูลล่าสุด")).toBeTruthy();
  });

  it("keeps what was typed and what was seen during a login", async () => {
    save.mockResolvedValueOnce({ next: "/login", keep: true });
    edit();
    type("ชื่อก๊วน", "ชื่อใหม่");
    await press("บันทึก");
    cleanup();
    edit();
    expect(field("ชื่อก๊วน").value).toBe("ชื่อใหม่");
    await press("บันทึก");
    expect(save.mock.calls[1].slice(0, 2)).toEqual(["g", "then"]);
  });
});
