// What an Admin changed in the group of someone else. Only an Admin reads it, on the page to manage the group.
import { expect, test, type Page } from "@playwright/test";
import { addDays, thaiToday } from "../lib/thai-date";
import { enter, makeGroup, members, type Member } from "./group-data";
import { pageWidth, tooSmall } from "./helpers";
import { db } from "./people";

const TITLE = "ประวัติการแก้ของผู้ดูแลระบบ";
const history = (page: Page) => page.locator(".admin-changes");
const entries = (page: Page) => history(page).getByRole("listitem");
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const withAdmin = async (...others: string[]) => {
  const [admin, ...rest] = await members("แอดมิน", ...others);
  await db.from("profiles").update({ is_admin: true }).eq("id", admin.id).throwOnError();
  return [admin, ...rest];
};
const as = async (page: Page, who: Member) => {
  await page.context().clearCookies();
  await enter(page, who);
};
const hide = (admin: Member, group: string, p_hidden = true) =>
  db.rpc("set_group_hidden", { p_user: admin.id, p_group: group, p_hidden }).throwOnError();

test("AC-GS-031-1, 031-2 and 031-5: what an Admin changes is in the history at once", async ({ page }) => {
  const [admin, organizer] = await withAdmin("ต้น");
  const { id } = await makeGroup(organizer);
  await enter(page, admin);
  await page.goto(`/groups/${id}/manage`);
  await expect(page.getByRole("heading", { name: TITLE })).toBeVisible();
  await expect(history(page)).toContainText("ยังไม่มีการแก้");
  await expect(history(page)).toContainText("ก๊วนของต้น");

  await page.getByLabel("ชื่อที่ใช้เรียก").fill("ก้อง");
  await button(page, "เพิ่ม").click();
  await expect(entries(page)).toHaveText([/^เพิ่มคนแอดมิน · \d+ .+ \d{4} \d\d:\d\d น\.$/]);
  await button(page, "ซ่อนก๊วน").click();
  await page.getByRole("dialog").getByRole("button", { name: "ซ่อนก๊วน" }).click();
  await expect(entries(page)).toHaveText([/^ซ่อนก๊วน/, /^เพิ่มคน/]);
  await button(page, "แสดงอีกครั้ง").click();
  await expect(entries(page)).toHaveText([/^แสดงก๊วนอีกครั้ง/, /^ซ่อนก๊วน/, /^เพิ่มคน/]);
  expect(await pageWidth(page)).toBe(page.viewportSize()!.width);
  expect(await tooSmall(page)).toEqual([]);
});

test("AC-GS-031-3: nobody else gets it, also not in what the server sends", async ({ page }) => {
  const [admin, organizer, player] = await withAdmin("ต้น", "มายด์");
  const { id } = await makeGroup(organizer, { periods: [{ starts: "19:00", ends: "20:00", people: [player] }] });
  await hide(admin, id);
  for (const who of [organizer, player]) {
    await as(page, who);
    for (const path of [`/groups/${id}/manage`, `/groups/${id}`]) {
      const html = await (await page.goto(path))!.text();
      for (const secret of [TITLE, "admin-changes", "แอดมิน", admin.id]) expect(html).not.toContain(secret);
      await expect(history(page)).toHaveCount(0);
    }
  }
});

test("AC-GS-031-2: the history of a group that is over or cancelled still opens", async ({ page }) => {
  const [admin, organizer] = await withAdmin("ต้น");
  const over = await makeGroup(organizer);
  const cancelled = await makeGroup(organizer);
  for (const { id } of [over, cancelled]) await hide(admin, id);
  await db.from("groups").update({ play_date: addDays(thaiToday(), -1) }).eq("id", over.id).throwOnError();
  await db.rpc("cancel_group", { p_user: admin.id, p_group: cancelled.id }).throwOnError();
  await enter(page, admin);
  await page.goto(`/groups/${over.id}`);
  await page.getByRole("link", { name: "จัดการก๊วน" }).click();
  await expect(entries(page)).toHaveText([/^ซ่อนก๊วน/]);
  await page.goto(`/groups/${cancelled.id}/manage`);
  await expect(entries(page)).toHaveText([/^ยกเลิกก๊วน/, /^ซ่อนก๊วน/]);
});

test("AC-GS-031-6: what an Admin changes in their own group is not kept", async ({ page }) => {
  const [admin] = await withAdmin();
  const { id } = await makeGroup(admin);
  await hide(admin, id);
  await enter(page, admin);
  await page.goto(`/groups/${id}/manage`);
  await expect(history(page)).toContainText("ยังไม่มีการแก้");
});

test("AC-GS-031-8: the Admin and then the organizer delete their accounts, and the history stays without the name", async ({ page }) => {
  const [admin, organizer] = await withAdmin("ต้น");
  const [reader] = await members("แอดมินคนอื่น");
  await db.from("profiles").update({ is_admin: true }).eq("id", reader.id).throwOnError();
  const { id } = await makeGroup(organizer);
  const deleteAccount = async (who: Member) => {
    await as(page, who);
    await page.goto("/account/delete");
    await page.getByLabel('พิมพ์ "ลบบัญชี" เพื่อยืนยัน').fill("ลบบัญชี");
    await button(page, "ลบบัญชีของฉัน").click();
    await expect(page).toHaveURL("/");
  };
  const read = async () => {
    await as(page, reader);
    await page.goto(`/groups/${id}/manage`);
  };

  await enter(page, admin);
  await page.goto(`/groups/${id}/edit`);
  await page.getByLabel("ชื่อก๊วน").fill("ก๊วนชื่อใหม่");
  await button(page, "บันทึก").click();
  await expect(page).toHaveURL(`/groups/${id}/manage?saved=1`);
  await button(page, "ซ่อนก๊วน").click();
  await page.getByRole("dialog").getByRole("button", { name: "ซ่อนก๊วน" }).click();
  await expect(entries(page)).toHaveText([/^ซ่อนก๊วนแอดมิน ·/, /^แก้ข้อมูลก๊วนแอดมิน ·/]);

  await deleteAccount(admin);
  await read();
  const nameless = [/^ซ่อนก๊วนผู้ใช้ที่ลบบัญชี ·/, /^แก้ข้อมูลก๊วนผู้ใช้ที่ลบบัญชี ·/];
  await expect(entries(page)).toHaveText(nameless);

  await deleteAccount(organizer);
  await read();
  await expect(entries(page)).toHaveText(nameless); // the group was cancelled by deleting, not by an Admin
  await expect(history(page)).toContainText("ก๊วนของผู้ใช้ที่ลบบัญชี");
  const { data } = await db.from("groups").select("organizer_id, cancelled_at").eq("id", id).single().throwOnError();
  expect([data!.organizer_id, data!.cancelled_at !== null]).toEqual([null, true]);
});
