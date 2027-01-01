// The list of groups, the page of one group, and the groups on the home page.
import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { addDays, formatThaiDay, thaiToday } from "../lib/thai-date";
import { enter, makeGroup, members, tomorrow } from "./group-data";
import { heading, isComputer, menu, pageWidth, tooSmall } from "./helpers";
import { db, member } from "./people";

const SECRET = "LINE: secret-contact";
const card = (page: Page, name: string) => page.locator(".group-card", { hasText: name });
const rows = (page: Page) => page.locator(".group-page .places");
const names = (page: Page) => page.locator(".people li");
/** Everything the server sends for a page: when it is opened, and when a link inside the app leads to it. */
async function sent(page: Page, path: string) {
  const opened = await page.request.get(path);
  const inside = await page.request.get(path, { headers: { RSC: "1" } });
  return (await opened.text()) + (await inside.text());
}
const two = (people: { id: string }[] = []) => [
  { starts: "19:00", ends: "20:00", courts: 3, capacity: 20, people },
  { starts: "20:00", ends: "22:00", courts: 7, capacity: 40 },
];

test("AC-GS-006-1, 026-1 and 004-1: a guest sees groups by day, with the numbers of each period", async ({ page }) => {
  const [organizer, player] = await members("ต้นลับ", "มายด์ลับ");
  const later = await makeGroup(organizer, { date: addDays(tomorrow(), 1) });
  const evening = await makeGroup(organizer, { periods: two([player]), skill: "กลาง", fee: 150, contact: SECRET });
  const morning = await makeGroup(organizer, { periods: [{ starts: "09:00", ends: "10:00" }] });
  await page.goto("/groups");
  await expect(card(page, evening.name).locator(".places")).toHaveText([
    "19:00–20:00 น.ว่าง 18 ที่2 จาก 20 คน3 คอร์ท", "20:00–22:00 น.ว่าง 39 ที่1 จาก 40 คน7 คอร์ท",
  ]);
  for (const text of ["19:00–22:00 น.", "สนามแบดลูกขนไก่ทอง เขตบางกะปิ", "กลาง · ประมาณ 150 บาทต่อคน"]) {
    await expect(card(page, evening.name)).toContainText(text);
  }
  // Never one sum of both periods. The made-up name is left out, because it can have these digits by chance.
  expect((await card(page, evening.name).innerText()).replace(evening.name, "")).not.toContain("57");
  const order = (await page.locator(".group-card h3").allTextContents()).filter((n) => [later, evening, morning].some((g) => g.name === n));
  expect(order).toEqual([morning.name, evening.name, later.name]);
  await expect(page.locator(".group-days section", { hasText: later.name }).getByRole("heading", { level: 2 }))
    .toHaveText(formatThaiDay(addDays(tomorrow(), 1)));
  const html = await sent(page, "/groups");
  for (const secret of ["ต้นลับ", "มายด์ลับ", "secret-contact", organizer.id, player.id]) expect(html).not.toContain(secret);
});

test("AC-GS-006-2, 006-3, 026-2 to 026-4: full, started and many periods", async ({ page }) => {
  const [organizer, player] = await members("ก", "ข");
  const full = await makeGroup(organizer, { periods: [{ starts: "19:00", ends: "24:00", capacity: 2, people: [player] }] });
  const five = await makeGroup(organizer, { periods: [10, 11, 12, 13, 14].map((h) => ({ starts: `${h}:00`, ends: `${h + 1}:00` })) });
  const started = await makeGroup(organizer, { date: thaiToday(), periods: [{ starts: "00:00", ends: "24:00" }] });
  const half = await makeGroup(organizer, { date: thaiToday(), periods: [{ starts: "00:00", ends: "23:58" }, { starts: "23:58", ends: "24:00" }] });
  const past = await makeGroup(organizer, { date: addDays(thaiToday(), -1) });
  await page.goto("/groups");
  await expect(card(page, full.name).locator(".places b")).toHaveText("เต็มแล้ว");
  await expect(card(page, full.name)).toContainText("19:00–24:00 น.");
  await expect(card(page, five.name).locator(".places")).toHaveCount(3);
  await expect(card(page, five.name)).toContainText("อีก 2 ช่วง");
  await expect(card(page, half.name).locator(".places b")).toHaveText(["เริ่มแล้ว", "ว่าง 9 ที่"]);
  for (const gone of [started, past]) await expect(card(page, gone.name)).toHaveCount(0);
});

test("AC-GS-007-1, 004-2, 005-2 and 008-2: a guest and another member open a group without any name", async ({ page }) => {
  const [organizer, player, left] = await members("ต้นลับ", "มายด์ลับ", "คนที่ออก");
  const group = await makeGroup(organizer, { periods: two([player, left]), contact: SECRET });
  // As someone who joined and then left every period
  await db.from("group_people").delete().eq("user_id", left.id).throwOnError();
  await page.goto("/groups");
  await card(page, group.name).click();
  await expect(page).toHaveURL(`/groups/${group.id}`);
  for (const who of [null, await member(), left]) {
    if (who) await enter(page, who);
    await page.goto(`/groups/${group.id}`);
    await expect(heading(page, group.name)).toBeVisible();
    await expect(page.locator(".group-top")).toContainText(`${formatThaiDay(tomorrow())} 19:00–22:00 น.`);
    await expect(rows(page)).toHaveText(["19:00–20:00 น.ว่าง 18 ที่2 จาก 20 คน3 คอร์ท", "20:00–22:00 น.ว่าง 39 ที่1 จาก 40 คน7 คอร์ท"]);
    await expect(page.getByText("เข้าร่วมแล้วจึงเห็นรายชื่อและช่องทางติดต่อ")).toBeVisible();
    for (const text of ["คนในก๊วน", "ติดต่อคนจัด", "ระดับฝีมือ", "ค่าใช้จ่าย", "แก้ข้อมูลล่าสุด"]) await expect(page.getByText(text)).toHaveCount(0);
    await expect(page.getByRole("link", { name: "จัดการก๊วน" })).toHaveCount(0);
    const html = await sent(page, `/groups/${group.id}`);
    for (const secret of ["ต้นลับ", "มายด์ลับ", "secret-contact", organizer.id, player.id]) expect(html).not.toContain(secret);
  }
});

test("AC-GS-008-1 and 005-1: a player in one period sees everyone in every period, and the contact", async ({ page }) => {
  const [organizer, me, other] = await members("ต้น", "มายด์", "อาร์ม");
  const group = await makeGroup(organizer, {
    contact: SECRET, fee: 0,
    periods: [{ starts: "19:00", ends: "20:00", people: [other, me] }, { starts: "20:00", ends: "22:00", people: [other] }],
  });
  await enter(page, me);
  await page.goto(`/groups/${group.id}`);
  await expect(page.getByText("คุณอยู่ในก๊วนนี้แล้ว 1 ช่วง")).toBeVisible();
  await expect(page.locator(".group-periods li")).toContainText(["อยู่ในช่วงนี้", "20:00–22:00"]);
  await expect(page.getByText("อยู่ในช่วงนี้", { exact: true })).toHaveCount(1);
  await expect(names(page)).toHaveText(["ตต้นคนจัดก๊วน", "มมายด์คุณ", "ออาร์ม"]);
  await expect(page.locator(".group-contact")).toContainText(SECRET);
  await expect(page.getByText("0 บาทต่อคน")).toBeVisible();
  // With the keyboard, as tabs work everywhere
  await page.getByRole("tab", { name: "19:00–20:00" }).click();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: "20:00–22:00" })).toBeFocused();
  await expect(names(page)).toHaveText(["ตต้นคนจัดก๊วน", "ออาร์ม"]);
  await expect(page.getByRole("link", { name: "จัดการก๊วน" })).toHaveCount(0);
  const html = await sent(page, `/groups/${group.id}`);
  for (const id of [organizer.id, other.id, me.id]) expect(html).not.toContain(id);
});

test("AC-GS-008-3 and 007-5: after the start, people still see the names, and the organizer the button", async ({ page }) => {
  const [organizer, me] = await members("ต้น", "มายด์");
  const group = await makeGroup(organizer, { date: addDays(thaiToday(), -1), periods: [{ starts: "19:00", ends: "20:00", people: [me] }] });
  await enter(page, me);
  await page.goto(`/groups/${group.id}`);
  await expect(rows(page).locator("b")).toHaveText("ผ่านไปแล้ว");
  await expect(names(page)).toHaveCount(2);
  await expect(page.getByText("คนจัดไม่ได้ใส่ช่องทางติดต่อ")).toBeVisible(); // AC-GS-005-3
  await expect(page.getByRole("tab")).toHaveCount(0); // one period has no tabs
  await expect(page.getByText(/ช่วงที่ 1/)).toHaveCount(0);

  await enter(page, organizer);
  await page.goto(`/groups/${group.id}`);
  await expect(names(page).first()).toHaveText("ตต้นคุณ (คนจัดก๊วน)");
  await page.getByRole("link", { name: "จัดการก๊วน" }).click();
  await expect(page).toHaveURL(`/groups/${group.id}/manage`);
});

test("AC-GS-007-3 and AC-CS-013-4: a group stays when its court is hidden, without a link to the court", async ({ page }) => {
  const organizer = await member();
  const hidden = await makeGroup(organizer, { court: "สนามเก่าสมมติ" });
  const shown = await makeGroup(organizer);
  await page.goto("/groups");
  await expect(card(page, hidden.name)).toBeVisible();
  await page.goto(`/groups/${hidden.id}`);
  await expect(page.locator("dl")).toContainText("สนามเก่าสมมติ5 ถ.สมมติ แขวงอนุสาวรีย์ เขตบางเขน");
  await expect(page.locator("dl a")).toHaveCount(0);
  await page.goto(`/groups/${shown.id}`);
  await expect(page.locator("dl").getByRole("link", { name: "สนามแบดลูกขนไก่ทอง" })).toHaveAttribute("href", /^\/courts\/\d+$/);
  await page.locator("dl").getByRole("link", { name: "สนามแบดลูกขนไก่ทอง" }).click();
  await expect(heading(page, "สนามแบดลูกขนไก่ทอง")).toBeVisible();
  await page.getByRole("link", { name: "กลับ", exact: true }).click(); // to the group, not to the list of courts
  await expect(heading(page, shown.name)).toBeVisible();
});

test("AC-GS-007-4: a group that does not exist", async ({ page }) => {
  for (const id of [randomUUID(), "nope", "%00", "1' or '1'='1"]) {
    await page.goto(`/groups/${id}`);
    await expect(heading(page, "ไม่พบหน้านี้")).toBeVisible();
  }
});

test("a long list of people: five first, then all, with a search", async ({ page }) => {
  const people = await members(...Array.from({ length: 22 }, (_, i) => `คนที่ ${i + 1} End`));
  const group = await makeGroup(people[0], { periods: [{ starts: "19:00", ends: "20:00", capacity: 30, people: people.slice(1) }] });
  await enter(page, people[21]);
  await page.goto(`/groups/${group.id}`);
  await expect(names(page)).toHaveCount(5);
  await expect(page.getByLabel("ค้นหาชื่อ")).toHaveCount(0);
  await page.getByRole("button", { name: "ดูทั้งหมด 22 คน" }).click();
  await expect(names(page)).toHaveCount(22);
  await page.getByLabel("ค้นหาชื่อ").fill(" 7 end ");
  await expect(names(page)).toHaveText([/คนที่ 7 End/, /คนที่ 17 End/]);
  await page.getByLabel("ค้นหาชื่อ").fill("ไม่มีคนนี้");
  await expect(page.getByText("ไม่พบชื่อนี้")).toBeVisible();
});

test("names are gone after logging out, also with Back", async ({ page }) => {
  const [organizer] = await members("ต้นลับ");
  const group = await makeGroup(organizer);
  await enter(page, organizer);
  await page.goto(`/groups/${group.id}`);
  await expect(names(page)).toHaveCount(1);
  await menu(page).getByRole("link", { name: "บัญชี" }).click();
  await page.getByRole("button", { name: "ออกจากระบบ" }).click();
  await expect(page).toHaveURL("/");
  await page.goBack(); // logging out took the place of the account page
  await expect(page).toHaveURL(`/groups/${group.id}`);
  await expect(page.getByText("เข้าร่วมแล้วจึงเห็นรายชื่อและช่องทางติดต่อ")).toBeVisible();
  await expect(page.getByText("ต้นลับ")).toHaveCount(0);
});

test("AC-GS-001-1: a new group is in the list at once, through the menu and with Back", async ({ page }) => {
  await makeGroup(await member()); // so the list has its button
  await enter(page, await member());
  await page.goto("/groups");
  await page.getByRole("link", { name: "สร้างก๊วน" }).click();
  const name = `ก๊วนใหม่ ${randomUUID().slice(0, 8)}`;
  await page.getByLabel("ชื่อก๊วน").fill(name);
  await page.getByLabel("สนาม", { exact: true }).selectOption({ index: 1 });
  await page.getByLabel("จำนวนคอร์ท").fill("3");
  await page.getByLabel("รับได้กี่คน").fill("20");
  await page.getByRole("button", { name: "สร้างก๊วน" }).click();
  await expect(page.getByText("สร้างก๊วนแล้ว")).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL("/groups");
  await expect(card(page, name)).toBeVisible();
  await menu(page).getByRole("link", { name: "สนาม" }).click();
  await expect(page).toHaveURL("/courts");
  await menu(page).getByRole("link", { name: "ก๊วน", exact: true }).click();
  await expect(card(page, name)).toContainText("1 จาก 20 คน");
});

test("AC-CS-017-1 and 017-3: the menu opens the list and stays marked on a group", async ({ page }) => {
  // Someone in the group: for others on a phone, the button to join takes the place of the menu
  const me = await member();
  const group = await makeGroup(await member(), { periods: [{ starts: "19:00", ends: "21:00", people: [me] }] });
  await enter(page, me);
  await page.goto("/courts");
  const button = menu(page).getByRole("link", { name: "ก๊วน", exact: true });
  await button.click();
  await expect(heading(page, "ก๊วนที่เปิดรับ")).toBeVisible();
  await expect(button).toHaveAttribute("aria-current", "page");
  await page.goto(`/groups/${group.id}`);
  await expect(button).toHaveAttribute("aria-current", "page");
  await page.getByRole("button", { name: "กลับ" }).click();
  await expect(page).toHaveURL("/groups");
});

test("AC-CS-018: long names and many people fit every width", async ({ page }) => {
  const long = "ชื่อยาวมาก".repeat(3);
  const [organizer, me] = await members(long, "A".repeat(30));
  const group = await makeGroup(organizer, {
    name: "ก".repeat(51), court: "ศูนย์ฝึกแบดมินตันตัวอย่างชื่อยาวมากสำหรับทดสอบการขึ้นบรรทัดใหม่บนมือถือ", skill: "พอเล่นได้", fee: 123456.75,
    contact: `https://example.com/${"x".repeat(170)}`,
    periods: [1, 2, 3].map((n) => ({ starts: `${19 + n}:00`, ends: `${20 + n}:00`, courts: 999, capacity: 33, people: [me] })),
  });
  await enter(page, me);
  for (const path of [`/groups/${group.id}`, "/groups"]) {
    await page.goto(path);
    await expect(path === "/groups" ? card(page, group.name) : heading(page, group.name)).toBeVisible();
    for (const width of [360, 768, 820, 821, 1023, 1024, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      expect(await pageWidth(page), `${path} at ${width}`).toBeLessThanOrEqual(width);
      expect(await tooSmall(page), `${path} at ${width}`).toEqual([]);
      const cut = await page.locator(":is(.group-page, .group-card, .group-top .wrap) *:not(svg *)").evaluateAll((all) =>
        all.filter((e) => e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 0 && getComputedStyle(e).display !== "inline").map((e) => `${e.tagName}.${e.className}`),
      );
      expect(cut, `${path} at ${width}`).toEqual([]);
    }
  }
});

test("cards stand side by side on a computer and below each other on a phone", async ({ page }) => {
  const organizer = await member();
  await makeGroup(organizer);
  await makeGroup(organizer);
  await page.goto("/groups");
  const day = page.locator(".group-days section", { has: page.locator(".group-card:nth-child(2)") }).first();
  await expect(day.locator(".group-card").nth(1)).toBeVisible();
  const [a, b] = [(await day.locator(".group-card").nth(0).boundingBox())!, (await day.locator(".group-card").nth(1).boundingBox())!];
  expect(a.y === b.y).toBe(isComputer(page));
});
