// What someone reads before they delete their account, and what the others in their groups see afterwards.
import { expect, test, type Page } from "@playwright/test";
import { addDays, thaiToday } from "../lib/thai-date";
import { enter, makeGroup, members, type Member } from "./group-data";
import { pageWidth, tooSmall } from "./helpers";
import { db, field } from "./people";

const CONTACT = "LINE: ton-contact";
const TELL = "BOS ยังไม่ส่งแจ้งเตือน กรุณาบอกคนในก๊วนก่อนลบบัญชี";
const GONE = "ผู้ใช้ที่ลบบัญชี";
const [early, late] = [{ starts: "19:00", ends: "20:00" }, { starts: "20:00", ends: "22:00" }];
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const effects = (page: Page) => page.locator(".results li");
const organizerIn = async (group: string) => (await db.from("groups").select("organizer_id, cancelled_at, contact").eq("id", group).single().throwOnError()).data!;
const as = async (page: Page, who: Member) => {
  await page.context().clearCookies();
  await enter(page, who);
};
const fits = async (page: Page) => {
  expect(await pageWidth(page)).toBe(page.viewportSize()!.width);
  expect(await tooSmall(page)).toEqual([]);
};
async function deleteAccount(page: Page, who: Member) {
  await as(page, who);
  await page.goto("/account/delete");
  await field(page, 'พิมพ์ "ลบบัญชี" เพื่อยืนยัน').fill("ลบบัญชี");
  await button(page, "ลบบัญชีของฉัน").click();
  await expect(page).toHaveURL("/");
}
/** From the hour that runs now: one started period, one later. The later one must fit in today. */
function todaysPeriods() {
  const hour = Number(new Date().toLocaleString("en-GB", { timeZone: "Asia/Bangkok", hour: "2-digit", hour12: false })) % 24;
  test.skip(hour >= 21, "no later periods fit in today any more");
  const time = (h: number) => `${String(h).padStart(2, "0")}:00`;
  return [0, 1, 2].map((n) => ({ starts: time(hour + n), ends: time(hour + n + 1) }));
}

test("AC-LG-014-1, 11, 12 and 13: the page says what happens, only what is true, and changes nothing by itself", async ({ page }) => {
  const [organizer, other] = await members("ต้น", "เอ");
  await enter(page, organizer);
  await page.goto("/account/delete");
  await expect(effects(page)).toHaveText(["ข้อมูลบัญชีของคุณจะถูกลบ เช่น ชื่อที่แสดงและอีเมล", "คุณจะออกจากระบบในทุกเครื่อง"]);

  const { id } = await makeGroup(organizer, { contact: CONTACT });
  await makeGroup(organizer, { date: addDays(thaiToday(), -1) });
  await makeGroup(other, { periods: [{ ...early, people: [organizer] }, { ...late, people: [organizer] }] });
  await page.reload();
  await expect(effects(page)).toHaveText([
    "ก๊วนที่คุณจัด 1 ก๊วนจะถูกยกเลิก", TELL, "คนในก๊วนจะไม่เห็นช่องทางติดต่อของคุณอีก", "ชื่อของคุณจะออกจากช่วงที่ยังไม่เริ่ม 2 ช่วง",
    "ข้อมูลบัญชีของคุณจะถูกลบ เช่น ชื่อที่แสดงและอีเมล", "คุณจะออกจากระบบในทุกเครื่อง",
  ]);
  await fits(page);
  await field(page, 'พิมพ์ "ลบบัญชี" เพื่อยืนยัน').fill("ลบ");
  await button(page, "ลบบัญชีของฉัน").click();
  await expect(page.getByText('พิมพ์ "ลบบัญชี" ให้ตรง บัญชีของคุณยังอยู่')).toBeVisible();
  await page.getByRole("link", { name: "ไม่ลบ" }).click();
  await expect(page).toHaveURL("/account");
  expect(await organizerIn(id)).toEqual({ organizer_id: organizer.id, cancelled_at: null, contact: CONTACT });
});

test("AC-LG-014-8, 9 and 10: a group that has begun", async ({ page }) => {
  const [now, next, last] = todaysPeriods();
  const [organizer, player, second, outside] = await members("ต้น", "มายด์", "เจมส์", "เอ");
  const long = "ก๊วนชื่อยาวมาก".repeat(3);
  const { id, name } = await makeGroup(organizer, {
    name: long, date: thaiToday(), contact: CONTACT,
    periods: [{ ...now, people: [player, second] }, { ...next, people: [player, second] }, { ...last, people: [player] }],
  });
  await enter(page, organizer);
  await page.goto("/account/delete");
  const span = (p: typeof now) => `${p.starts}–${p.ends}`;
  await expect(effects(page).first()).toHaveText(
    `${name}เริ่มแล้ว ช่วง ${span(next)} น. ที่ยังไม่เริ่มจะถูกยกเลิก มีคนอื่น 2 คนลงช่วงนี้ ช่วง ${span(last)} น. ที่ยังไม่เริ่มจะถูกยกเลิก มีคนอื่น 1 คนลงช่วงนี้`,
  );
  await expect(effects(page).nth(1)).toHaveText(TELL);
  await fits(page);

  // A player goes first: only out of what has not started
  await deleteAccount(page, second);
  await as(page, player);
  await page.goto(`/groups/${id}`);
  const names = page.getByRole("list", { name: "รายชื่อ" }).getByRole("listitem");
  await expect(names.filter({ hasText: GONE })).toHaveCount(1);
  await expect(names.filter({ hasText: "คนจัดก๊วน" })).toContainText("ต้น");
  await page.getByRole("tab").nth(1).click();
  await expect(names).toHaveCount(2);
  await expect(names.filter({ hasText: GONE })).toHaveCount(0);

  await deleteAccount(page, organizer);
  await as(page, player);
  await page.goto(`/groups/${id}`);
  await expect(page.getByRole("tab").nth(0)).toContainText("เริ่มแล้ว");
  await expect(page.getByRole("tab").nth(1)).toContainText("ถูกยกเลิก");
  await expect(page.getByRole("tab").nth(2)).toContainText("ถูกยกเลิก");
  await expect(names.filter({ hasText: GONE })).toHaveCount(2);
  await expect(names.first()).toContainText(GONE);
  await expect(names.first()).toContainText("คนจัดก๊วน");
  await expect(names.filter({ hasText: "คนจัดก๊วน" })).toHaveCount(1);
  await expect(page.getByText(CONTACT)).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "ติดต่อคนจัด" })).toHaveCount(0);
  await expect(page.getByText("ต้น", { exact: true })).toHaveCount(0);
  await fits(page);

  await as(page, outside);
  await page.goto(`/groups/${id}`);
  await expect(page.getByText(GONE)).toHaveCount(0); // names are still for people in the group only
});

test("AC-LG-014-3 to 5: what the others see of groups that were still to come, and of one that is over", async ({ page }) => {
  const [organizer, player, admin] = await members("ต้น", "มายด์", "แอดมิน");
  await db.from("profiles").update({ is_admin: true }).eq("id", admin.id).throwOnError();
  const coming = await makeGroup(organizer, { contact: CONTACT, periods: [{ ...early, people: [player] }, late] });
  const over = await makeGroup(organizer, { date: addDays(thaiToday(), -1), periods: [{ ...early, people: [player] }] });
  const theirs = await makeGroup(player, { periods: [{ ...early, capacity: 2, people: [organizer] }] });
  await deleteAccount(page, organizer);

  await as(page, player);
  await page.goto("/my-groups");
  await expect(page.getByText(coming.name)).toBeVisible();
  await expect(page.getByText("ก๊วนถูกยกเลิก").first()).toBeVisible();
  await page.goto(`/groups/${over.id}`);
  await expect(page.getByRole("list", { name: "รายชื่อ" })).toContainText(GONE);
  await page.goto(`/groups/${theirs.id}/manage`);
  await expect(page.getByText(GONE)).toHaveCount(0);
  await expect(page.getByText("1/2 คน").or(page.getByText("ว่าง 1 ที่")).first()).toBeVisible();

  await page.goto("/groups");
  await expect(page.getByText(theirs.name)).toBeVisible();
  await expect(page.getByText(coming.name)).toHaveCount(0);

  await as(page, admin);
  await page.goto(`/groups/${coming.id}/manage`);
  await expect(page.getByText(`กำลังจัดการก๊วนของ ${GONE}`)).toBeVisible();
  await expect(button(page, "ยกเลิกก๊วน")).toHaveCount(0);
  await fits(page);
});
