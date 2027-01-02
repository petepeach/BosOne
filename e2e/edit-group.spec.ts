// The organizer edits and cancels a group, and what the people in it see.
import { expect, test, type Page } from "@playwright/test";
import { addDays, thaiToday } from "../lib/thai-date";
import { enter, makeGroup, members, type Member } from "./group-data";
import { pageWidth, tooSmall } from "./helpers";
import { db } from "./people";

const [early, late] = [{ starts: "19:00", ends: "20:00" }, { starts: "20:00", ends: "22:00" }];
const yesterday = () => addDays(thaiToday(), -1);
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const dialog = (page: Page) => page.getByRole("dialog");
const period = (page: Page, n: number) => page.getByRole("group", { name: `ช่วงที่ ${n}` });
const limit = (page: Page) => page.getByLabel("รับได้กี่คน");
const edit = async (page: Page, organizer: Member, id: string) => {
  await enter(page, organizer);
  await page.goto(`/groups/${id}/edit`);
  await expect(button(page, "บันทึก")).toBeEnabled();
};
const other = async (page: Page, who: Member) => {
  const theirs = await (await page.context().browser()!.newContext({ baseURL: test.info().project.use.baseURL })).newPage();
  await enter(theirs, who);
  return theirs;
};

test("AC-GS-019-1 to 019-5 and 007-2: changes a group from its manage page", async ({ page }) => {
  const [organizer, mind] = await members("ต้น", "มายด์");
  const { id } = await makeGroup(organizer, { contact: "LINE: old", periods: [{ ...early, capacity: 4, people: [mind] }] });
  await enter(page, organizer);
  await page.goto(`/groups/${id}`);
  await expect(page.getByText("แก้ข้อมูลล่าสุด")).toHaveCount(0);
  await page.goto(`/groups/${id}/manage`);
  await page.getByRole("link", { name: "แก้ข้อมูลก๊วน" }).click();
  await expect(page.getByText("BOS ยังไม่ส่งแจ้งเตือน กรุณาบอกคนในก๊วนเอง")).toBeVisible();
  await expect(page.getByText("มีคนอื่น 1 คนลงช่วงนี้แล้ว อย่าลืมบอกเขา")).toBeVisible();
  expect(await pageWidth(page)).toBe(page.viewportSize()!.width);
  expect(await tooSmall(page)).toEqual([]);
  await limit(page).fill("1");
  await page.getByLabel("ชื่อก๊วน").fill("");
  await button(page, "บันทึก").click();
  await expect(page.getByLabel("ชื่อก๊วน")).toHaveAccessibleDescription("ใส่ชื่อก๊วน");
  await expect(limit(page)).toHaveAccessibleDescription(/ต้องรับอย่างน้อย 2 คน รวมคุณ/);

  await page.getByLabel("ชื่อก๊วน").fill("ชื่อใหม่");
  await limit(page).fill("2");
  await button(page, "บันทึก").click();
  await expect(page).toHaveURL(new RegExp(`/groups/${id}/manage\\?saved=1$`));
  await expect(page.getByText("บันทึกแล้ว")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name: "ชื่อใหม่" })).toBeVisible();
  await expect(page.getByText("2 จาก 2 คน").first()).toBeVisible();
  await page.goto(`/groups/${id}`);
  await expect(page.getByText("แก้ข้อมูลล่าสุด")).toBeVisible();
});

test("AC-GS-019-2 and 030-1: someone joined while the form was open, so the limit cannot go below them", async ({ page }) => {
  const [organizer, a, b] = await members("ต้น", "เอ", "บี");
  const { id } = await makeGroup(organizer, { periods: [{ ...early, capacity: 5, people: [a] }, late] });
  await edit(page, organizer, id);
  const first = (await db.from("group_periods").select("id").eq("group_id", id).order("starts").throwOnError()).data![0].id;
  await db.rpc("join_group", { p_user: b.id, p_group: id, p_periods: [first] }).throwOnError();
  const field = period(page, 1).getByLabel("รับได้กี่คน");
  await field.fill("2");
  await button(page, "บันทึก").click();
  await expect(field).toHaveAccessibleDescription("ตอนนี้มี 3 คน จำนวนสูงสุดต้องไม่ต่ำกว่า 3");
  await expect(field).toBeFocused();
  await field.fill("3");
  await button(page, "บันทึก").click();
  await expect(page).toHaveURL(/saved=1$/);
});

test("AC-GS-030-3 to 030-7, 030-9, 030-12 and 030-14: deletes and adds periods", async ({ page }) => {
  const [organizer, mind] = await members("ต้น", "มายด์");
  const { id, name } = await makeGroup(organizer, { contact: "LINE: ours", periods: [early, { ...late, people: [mind] }] });
  await edit(page, organizer, id);
  await button(page, "ลบช่วงนี้ ช่วงที่ 2").click();
  await expect(page.getByRole("button", { name: /^ลบช่วงนี้/ })).toHaveCount(0); // the last one stays
  await button(page, "บันทึก").click();
  await expect(dialog(page)).toHaveAccessibleName("ลบช่วง 20:00–22:00 น.?");
  await expect(dialog(page)).toHaveAccessibleDescription("มี 1 คนลงช่วงนี้ ทุกคนจะหลุดออก เปิดกลับไม่ได้ และ BOS ยังไม่ส่งแจ้งเตือน");
  // Opened directly, this page has the looks of the question too
  await expect(dialog(page).locator(".confirm-buttons")).toHaveCSS("display", "grid");
  await page.keyboard.press("Escape");
  await expect(dialog(page)).toBeHidden();
  await expect(period(page, 2).getByLabel("เวลาเริ่ม")).toHaveValue("20:00");

  await button(page, "ลบช่วงนี้ ช่วงที่ 2").click();
  await button(page, "เพิ่มช่วงเวลา").click();
  await period(page, 2).getByLabel("เวลาจบ").selectOption("21:00");
  await period(page, 2).getByLabel("จำนวนคอร์ท").fill("1");
  await period(page, 2).getByLabel("รับได้กี่คน").fill("6");
  await button(page, "บันทึก").click();
  await dialog(page).getByRole("button", { name: "ลบช่วง" }).click();
  await expect(page).toHaveURL(/saved=1$/);
  await expect(page.getByRole("tab")).toHaveCount(3);
  await page.getByRole("tab", { name: /ถูกยกเลิก/ }).click();
  await expect(page.getByRole("list", { name: "รายชื่อ" })).toContainText("มายด์");
  await expect(page.getByRole("button", { name: /^นำมายด์ออก/ })).toHaveCount(0);

  const theirs = await other(page, mind);
  await theirs.goto("/my-groups");
  await expect(theirs.locator(".my-group", { hasText: name })).toContainText("ช่วงนี้ถูกยกเลิก");
  await theirs.goto(`/groups/${id}`);
  await expect(theirs.getByText("ช่วงนี้ถูกยกเลิก").first()).toBeVisible();
  await expect(theirs.getByText("LINE: ours")).toBeVisible();
  await expect(theirs.getByRole("button", { name: /ออกจาก/ })).toHaveCount(0);
  await theirs.getByRole("checkbox", { name: /19:00–20:00/ }).check();
  await theirs.getByRole("button", { name: /เข้าร่วม/ }).click();
  await expect(theirs.getByText("คุณอยู่ในก๊วนนี้แล้ว 1 ช่วง")).toBeVisible();
  await theirs.context().close();
});

test("AC-GS-030-13: taken out of one period, and the other one is deleted", async ({ page }) => {
  const [organizer, mind] = await members("ต้นลับ", "มายด์");
  const { id } = await makeGroup(organizer, { contact: "LINE: ours", periods: [{ ...early, people: [mind] }, { ...late, people: [mind] }] });
  await enter(page, organizer);
  await page.goto(`/groups/${id}/manage`);
  await page.getByRole("button", { name: "นำมายด์ออก" }).click();
  await dialog(page).getByRole("button", { name: /^นำ.*ออก$/ }).click();
  await expect(page.getByRole("list", { name: "นำออกแล้ว" })).toContainText("มายด์");
  const theirs = await other(page, mind);
  await theirs.goto(`/groups/${id}`);
  await expect(theirs.getByText("LINE: ours")).toBeVisible(); // still in the second period
  await page.goto(`/groups/${id}/edit`);
  await button(page, "ลบช่วงนี้ ช่วงที่ 2").click();
  await button(page, "บันทึก").click();
  await dialog(page).getByRole("button", { name: "ลบช่วง" }).click();
  await expect(page).toHaveURL(/saved=1$/);
  await theirs.reload();
  await expect(theirs.getByText("คุณถูกนำออกจากช่วง 19:00–20:00 น. จึงเข้าร่วมช่วงอื่นเองไม่ได้ ต้องให้คนจัดหรือผู้ดูแลระบบเพิ่มกลับ")).toBeVisible();
  await expect(theirs.getByRole("button", { name: /เข้าร่วม/ })).toHaveCount(0);
  const sent = (await (await theirs.request.get(`/groups/${id}`)).text()) + (await (await theirs.request.get(`/groups/${id}`, { headers: { RSC: "1" } })).text());
  for (const secret of ["LINE: ours", "ต้นลับ"]) expect(sent).not.toContain(secret);
  await theirs.context().close();
});

test("AC-GS-030-16: the only record of someone taken out stays, and they can be added back from it", async ({ page }) => {
  const [organizer, mind] = await members("ต้น", "มายด์");
  const { id } = await makeGroup(organizer, { periods: [{ ...early, people: [mind] }, late] });
  await enter(page, organizer);
  await page.goto(`/groups/${id}/manage`);
  await page.getByRole("button", { name: "นำมายด์ออก" }).click();
  await dialog(page).getByRole("button", { name: /^นำ.*ออก$/ }).click();
  await expect(page.getByRole("list", { name: "นำออกแล้ว" })).toContainText("มายด์");
  await page.goto(`/groups/${id}/edit`);
  await button(page, "ลบช่วงนี้ ช่วงที่ 1").click();
  await button(page, "บันทึก").click();
  await expect(page).toHaveURL(/saved=1$/);
  await page.getByRole("tab", { name: /ถูกยกเลิก/ }).click();
  await button(page, "เพิ่มมายด์กลับ").click();
  await dialog(page).getByRole("button", { name: "เพิ่มกลับ", exact: true }).click();
  await page.getByRole("tab", { name: /20:00–22:00/ }).click();
  await expect(page.getByRole("list", { name: "รายชื่อ" })).toContainText("มายด์");
});

test("AC-GS-030-6: a period with only the organizer goes away without a question", async ({ page }) => {
  const [organizer] = await members("ต้น");
  const { id } = await makeGroup(organizer, { periods: [early, late] });
  await edit(page, organizer, id);
  await button(page, "ลบช่วงนี้ ช่วงที่ 1").click();
  await button(page, "บันทึก").click();
  await expect(page).toHaveURL(/saved=1$/);
  await expect(page.getByRole("tab")).toHaveCount(0);
  await expect(page.getByText("19:00–20:00")).toHaveCount(0);
});

test("AC-GS-020-1 to 020-4, 021-2, 021-3 and 019-6: cancels the whole group", async ({ page }) => {
  const [organizer, mind] = await members("ต้น", "มายด์");
  const { id, name } = await makeGroup(organizer, { contact: "LINE: ours", periods: [{ ...early, people: [mind] }] });
  await edit(page, organizer, id); // stays open in a second tab
  const tab = await page.context().newPage();
  await tab.goto(`/groups/${id}/manage`);
  const ask = button(tab, "ยกเลิกก๊วน").and(tab.locator(".group-tools > *"));
  await ask.click();
  await expect(dialog(tab)).toHaveAccessibleName("ยกเลิกก๊วนนี้?");
  await expect(dialog(tab)).toHaveAccessibleDescription("เปิดกลับไม่ได้ และ BOS ยังไม่ส่งแจ้งเตือน");
  await dialog(tab).getByRole("button", { name: "ไม่ยกเลิก" }).click();
  await expect(ask).toBeFocused();
  expect((await db.from("groups").select("cancelled_at").eq("id", id).single()).data!.cancelled_at).toBeNull();
  await ask.click();
  await dialog(tab).getByRole("button", { name: "ยกเลิกก๊วน", exact: true }).click();
  await expect(tab.getByText("ยกเลิกก๊วนแล้ว อย่าลืมบอกคนในก๊วน")).toBeVisible();
  await expect(tab.getByText("ก๊วนนี้ถูกยกเลิกแล้ว เปิดกลับไม่ได้")).toBeVisible();
  await expect(tab.getByRole("list", { name: "รายชื่อ" })).toContainText("มายด์");
  await expect(tab.getByRole("link", { name: "แก้ข้อมูลก๊วน" })).toHaveCount(0);
  await expect(ask).toHaveCount(0);

  await limit(page).fill("5");
  await button(page, "บันทึก").click();
  await expect(page).toHaveURL(new RegExp(`/groups/${id}/manage$`));
  await page.goto(`/groups/${id}/edit`);
  await expect(page).toHaveURL(new RegExp(`/groups/${id}/manage$`));

  const theirs = await other(page, mind);
  await theirs.goto("/groups");
  await expect(theirs.getByText(name)).toHaveCount(0);
  await theirs.goto("/my-groups");
  await expect(theirs.locator(".my-group", { hasText: name })).toContainText("ก๊วนถูกยกเลิก");
  await theirs.goto(`/groups/${id}`);
  await expect(theirs.getByText("ก๊วนนี้ถูกยกเลิกแล้ว")).toBeVisible();
  await expect(theirs.getByRole("button", { name: /เข้าร่วม|ออกจาก/ })).toHaveCount(0);
  await theirs.context().close();
});

test("AC-GS-020-5, 021-1, 019-8 and 030-8: once it has begun", async ({ page }) => {
  const [organizer] = await members("ต้น");
  // From midnight until now is always over or running, and tomorrow never comes: one started period, one later, whatever the time is
  const hour = Number(new Date().toLocaleString("en-GB", { timeZone: "Asia/Bangkok", hour: "2-digit", hour12: false })) % 24;
  test.skip(hour >= 22, "no later period fits in today any more");
  const time = (h: number) => `${String(h).padStart(2, "0")}:00`;
  const { id } = await makeGroup(organizer, {
    date: thaiToday(), periods: [{ starts: time(hour), ends: time(hour + 1) }, { starts: time(hour + 1), ends: time(hour + 2) }],
  });
  await edit(page, organizer, id);
  await expect(page.getByLabel("ชื่อก๊วน")).toBeDisabled();
  await expect(period(page, 1).getByLabel("รับได้กี่คน")).toBeDisabled();
  await expect(page.getByText("ช่วงนี้เริ่มแล้ว แก้ไขไม่ได้")).toBeVisible();
  // BUG-37: the box under "ข้อมูลหลัก" is as far from its heading as the periods are from theirs
  const under = (title: string) => page.getByRole("heading", { name: title, exact: true }).evaluate((h2) =>
    Math.round(h2.nextElementSibling!.getBoundingClientRect().top - h2.getBoundingClientRect().bottom));
  expect(await under("ข้อมูลหลัก")).toBe(await under("เวลาและจำนวนคน"));
  await period(page, 2).getByLabel("รับได้กี่คน").fill("7");
  await page.getByLabel("ช่องทางติดต่อ").fill("LINE: new");
  await button(page, "บันทึก").click();
  await expect(page).toHaveURL(/saved=1$/);
  await expect(button(page, "ยกเลิกก๊วน")).toHaveCount(0);
  await page.goto(`/groups/${id}`);
  await expect(page.getByText("LINE: new")).toBeVisible();

  const past = await makeGroup(organizer, { date: yesterday() });
  await page.goto(`/groups/${past.id}/edit`);
  await expect(page).toHaveURL(new RegExp(`/groups/${past.id}/manage$`));
  await expect(page.getByText("ก๊วนนี้เริ่มแล้ว แก้ไขไม่ได้")).toBeVisible();
});

test("AC-GS-019-7: an old form does not write over a newer change", async ({ page }) => {
  const [organizer] = await members("ต้น");
  const { id } = await makeGroup(organizer);
  await edit(page, organizer, id);
  const second = await page.context().newPage();
  await second.goto(`/groups/${id}/edit`);
  await limit(second).fill("8");
  await button(second, "บันทึก").click();
  await expect(second).toHaveURL(/saved=1$/);
  await limit(page).fill("9");
  await button(page, "บันทึก").click();
  await expect(page.getByText(/ก๊วนนี้ถูกแก้ไปแล้ว/)).toBeVisible();
  await button(page, "ดูข้อมูลล่าสุด").click();
  await expect(limit(page)).toHaveValue("8");
});

test("AC-GS-018-3: only the organizer can open the form", async ({ page }) => {
  const [organizer, mind] = await members("ต้น", "มายด์");
  const { id } = await makeGroup(organizer, { contact: "LINE: secret", periods: [early] });
  await page.goto(`/groups/${id}/edit`);
  await expect(page).toHaveURL(/\/login\?/);
  await enter(page, mind);
  const answer = await page.goto(`/groups/${id}/edit`);
  expect(await answer!.text()).not.toContain("LINE: secret");
  await expect(button(page, "บันทึก")).toHaveCount(0);
});
