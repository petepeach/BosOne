// "My groups", the organizer's page with the names, and the button that copies the link of a group.
import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { addDays, thaiToday } from "../lib/thai-date";
import { enter, makeGroup, members, tomorrow } from "./group-data";
import { heading, isComputer, menu, pageWidth, tooSmall } from "./helpers";
import { db, member } from "./people";

const yesterday = () => addDays(thaiToday(), -1);
const card = (page: Page, name: string) => page.locator(".my-group", { hasText: name });
const lines = (page: Page, name: string) => card(page, name).locator(".my-period");
const tab = (page: Page, name: string) => page.getByRole("navigation", { name: "ก๊วนของฉัน" }).getByRole("link", { name });
const names = (page: Page) => page.locator(".people li");
const copyButton = (page: Page) => page.getByRole("button", { name: "คัดลอกลิงก์ก๊วน" });
const hours = (...starts: number[]) => starts.map((h) => ({ starts: `${h}:00`, ends: `${h + 1}:00` }));

/** What does not fit in its box, at every width that matters. */
async function fits(page: Page, inside: string) {
  for (const width of [360, 768, 820, 821, 1023, 1024, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    expect(await pageWidth(page), `${width}`).toBeLessThanOrEqual(width);
    expect(await tooSmall(page), `${width}`).toEqual([]);
    const cut = await page.locator(`:is(${inside}) *:not(svg *)`).evaluateAll((all) =>
      all.filter((e) => e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 0 && getComputedStyle(e).display !== "inline").map((e) => `${e.tagName}.${e.className}`),
    );
    expect(cut, `${width}`).toEqual([]);
  }
}

test("AC-GS-012-1, 012-2, 012-6 and 012-7: the groups I joined", async ({ page }) => {
  const [me, other] = await members("มายด์", "ต้น");
  const mine = { people: [me] };
  const [a, b, c] = hours(18, 19, 20);
  const three = await makeGroup(other, { date: addDays(tomorrow(), 1), periods: [{ ...a, ...mine }, b, { ...c, ...mine }] });
  const one = await makeGroup(other, { periods: [{ ...a, ...mine }] });
  const old = await makeGroup(other, { date: yesterday(), periods: [{ ...a, ...mine }] });
  const own = await makeGroup(me);
  const foreign = await makeGroup(other);
  await enter(page, me);
  await page.goto("/courts");
  await menu(page).getByRole("link", { name: "ก๊วนของฉัน" }).click();
  await expect(heading(page, "ก๊วนของฉัน")).toBeVisible();
  await expect(tab(page, "ที่ลงชื่อไว้")).toHaveAttribute("aria-current", "page");
  await expect(page.locator(".my-group h3")).toHaveText([one.name, three.name, old.name]);
  await expect(lines(page, one.name)).toHaveText(["18:00–19:00 น. อยู่ในก๊วน"]);
  await expect(lines(page, three.name)).toHaveText(["18:00–19:00 น. อยู่ในช่วงนี้", "20:00–21:00 น. อยู่ในช่วงนี้"]);
  await expect(page.locator("section", { has: page.getByRole("heading", { name: "ผ่านไปแล้ว" }) }).locator(".my-group h3")).toHaveText([old.name]);
  await expect(lines(page, old.name)).toHaveText(["18:00–19:00 น. ผ่านไปแล้ว"]);
  // The time and what it says are on one line, also at 360 px
  expect((await lines(page, three.name).first().boundingBox())!.height).toBeLessThan(45);
  const html = await page.content();
  for (const hidden of [foreign.name, other.id, me.id]) expect(html).not.toContain(hidden);
  await expect(card(page, own.name)).toHaveCount(0);
  await card(page, three.name).click();
  await expect(page).toHaveURL(`/groups/${three.id}`);
});

test("AC-GS-012-6 and 012-8: the groups I organize, and Back returns to them", async ({ page }) => {
  const [me, player] = await members("มายด์", "ต้น");
  const [a, b] = hours(19, 20);
  const two = await makeGroup(me, { periods: [{ ...a, capacity: 20, people: [player] }, { ...b, capacity: 40 }] });
  const old = await makeGroup(me, { date: yesterday() });
  const joined = await makeGroup(player, { periods: [{ ...a, people: [me] }] });
  await enter(page, me);
  await page.goto("/my-groups");
  await tab(page, "ที่ฉันจัด").click();
  await expect(page).toHaveURL("/my-groups?tab=organized");
  await expect(tab(page, "ที่ฉันจัด")).toHaveAttribute("aria-current", "page");
  await expect(page.locator(".my-group h3")).toHaveText([two.name, old.name]);
  await expect(lines(page, two.name)).toHaveText(["19:00–20:00 น. 2/20 คน", "20:00–21:00 น. 1/40 คน"]);
  await expect(card(page, joined.name)).toHaveCount(0);
  await card(page, two.name).click();
  await expect(page).toHaveURL(`/groups/${two.id}/manage`);
  await expect(heading(page, two.name)).toBeVisible();
  await page.getByRole("button", { name: "กลับ" }).click();
  await expect(page).toHaveURL("/my-groups?tab=organized");
  await expect(card(page, two.name)).toBeVisible();
});

test("AC-GS-012-3, 012-4 and 012-5: nothing joined, also after leaving, and nothing organized", async ({ page }) => {
  const me = await member();
  const group = await makeGroup(await member(), { periods: [{ starts: "19:00", ends: "20:00", people: [me] }] });
  await enter(page, me);
  await page.goto("/my-groups");
  await expect(card(page, group.name)).toBeVisible();
  await db.from("group_people").delete().eq("user_id", me.id).throwOnError();
  await page.reload();
  await expect(page.getByRole("heading", { name: "คุณยังไม่ได้ลงชื่อก๊วนไหน" })).toBeVisible();
  await expect(page.locator(".no-groups").getByRole("link", { name: "ดูก๊วนที่เปิดรับ" })).toHaveAttribute("href", "/groups");
  await tab(page, "ที่ฉันจัด").click();
  await expect(page.getByRole("heading", { name: "คุณยังไม่ได้จัดก๊วน" })).toBeVisible();
  await page.locator(".no-groups").getByRole("link", { name: "สร้างก๊วน" }).click();
  await expect(page).toHaveURL("/groups/new");
});

test("AC-GS-012-9: two devices of one person show the same after opening it again", async ({ page, browser }) => {
  const [me, other] = await members("มายด์", "ต้น");
  const group = await makeGroup(other);
  const second = await (await browser.newContext({ baseURL: test.info().project.use.baseURL })).newPage();
  for (const device of [page, second]) {
    await enter(device, me);
    await device.goto("/my-groups");
    await expect(card(device, group.name)).toHaveCount(0);
  }
  await page.goto(`/groups/${group.id}`);
  await page.getByRole("button", { name: "เข้าร่วมก๊วน" }).click();
  await expect(page.getByText("คุณอยู่ในก๊วนนี้แล้ว")).toBeVisible();
  await menu(page).getByRole("link", { name: "ก๊วนของฉัน" }).click();
  await expect(card(page, group.name)).toBeVisible();
  await second.reload();
  await expect(card(second, group.name)).toBeVisible();
  await second.context().close();
});

test("a guest logs in first and returns to the list they asked for", async ({ page }) => {
  await page.goto("/my-groups?tab=organized");
  await expect(page.getByText("เข้าสู่ระบบเพื่อดูก๊วนของคุณ")).toBeVisible();
  expect(new URL(page.url()).searchParams.get("next")).toBe("/my-groups?tab=organized");
});

test("AC-GS-013-1, 013-3 and 013-4: everyone in each period, at the first one that has not ended", async ({ page }) => {
  const people = await members("คนจัด", ...Array.from({ length: 7 }, (_, i) => `คนที่ ${i + 1}`));
  const one = await makeGroup(people[0], { periods: [{ starts: "19:00", ends: "20:00", capacity: 12, people: people.slice(1) }] });
  await enter(page, people[0]);
  await page.goto(`/groups/${one.id}/manage`);
  await expect(page.locator(".group-page .places")).toHaveText("19:00–20:00 น.ว่าง 4 ที่8 จาก 12 คน2 คอร์ท");
  await expect(page.getByRole("heading", { name: "คนในก๊วน 8 คน" })).toBeVisible();
  await expect(page.getByRole("tab")).toHaveCount(0);
  await page.getByRole("button", { name: "ดูทั้งหมด 8 คน" }).click();
  await expect(names(page)).toHaveText([/คนจัดคุณ \(คนจัดก๊วน\)/, ...Array.from({ length: 7 }, (_, i) => new RegExp(`คนที่ ${i + 1}นำออก$`))]); // the organizer has no button
  await expect(page.getByText("นำออกแล้ว")).toHaveCount(0);
  await expect(menu(page).getByRole("link", { name: "ก๊วนของฉัน" })).toHaveAttribute("aria-current", "page");

  // The first period has ended, the second is running, the third is still to come
  const half = await makeGroup(people[0], { date: thaiToday(), periods: [
    { starts: "00:00", ends: "00:01", courts: 1 }, { starts: "00:01", ends: "23:58", courts: 3, people: [people[1]] }, { starts: "23:58", ends: "24:00", courts: 5 },
  ] });
  await page.goto(`/groups/${half.id}/manage`);
  await expect(page.getByRole("tab")).toHaveText(["00:00–00:01ผ่านไปแล้ว", "00:01–23:58เริ่มแล้ว", "23:58–24:001/10 คน"]);
  await expect(page.getByRole("tab", { selected: true })).toContainText("00:01–23:58");
  await expect(page.getByText("ช่วงนี้เริ่มแล้ว แก้ไขไม่ได้")).toBeVisible();
  await expect(names(page)).toHaveCount(2);
  await page.getByRole("tab", { name: "23:58–24:00" }).click();
  await expect(page.getByText("ช่วงนี้เริ่มแล้ว แก้ไขไม่ได้")).toHaveCount(0);
  await expect(page.getByRole("tabpanel")).toContainText("5 คอร์ท");
  await expect(page.getByRole("heading", { name: "รายชื่อช่วง 23:58–24:00 น. 1 คน" })).toBeVisible();
  await expect(page.getByText("ยังไม่มีคนอื่นลงชื่อ")).toBeVisible(); // AC-GS-013-2
});

test("AC-GS-013-5 and 013-7: more than three periods are chosen from a list", async ({ page }) => {
  const people = await members(...Array.from({ length: 20 }, (_, i) => `คนที่ ${i + 1}`));
  const group = await makeGroup(people[0], {
    periods: hours(10, 11, 12, 13, 14).map((p, i) => ({ ...p, courts: i + 1, capacity: 20, people: people.slice(1) })),
  });
  await enter(page, people[0]);
  await page.goto(`/groups/${group.id}/manage`);
  await expect(page.getByRole("tab")).toHaveCount(0);
  for (const [i, h] of [10, 11, 12, 13, 14].entries()) {
    await page.getByLabel("เลือกช่วง").selectOption({ label: `${h}:00–${h + 1}:00 น. 20/20 คน` });
    await expect(page.locator(".group-page .places")).toHaveText(`${h}:00–${h + 1}:00 น.เต็มแล้ว20 จาก 20 คน${i + 1} คอร์ท`);
    await page.getByRole("button", { name: "ดูทั้งหมด 20 คน" }).click();
    await expect(names(page)).toHaveCount(20);
    expect(await pageWidth(page)).toBeLessThanOrEqual(page.viewportSize()!.width);
  }
});

test("AC-GS-013-6 and 013-8: a hundred people, with the numbers and the search in sight while scrolling", async ({ page }) => {
  test.slow(); // a hundred accounts
  const people: Awaited<ReturnType<typeof members>> = [];
  while (people.length < 100) people.push(...(await members(...Array.from({ length: 20 }, (_, i) => `คนที่ ${people.length + i + 1}.`))));
  const group = await makeGroup(people[0], { periods: [{ starts: "19:00", ends: "20:00", capacity: 100, people: people.slice(1) }] });
  await enter(page, people[0]);
  await page.goto(`/groups/${group.id}/manage`);
  await expect(names(page)).toHaveCount(5);
  await page.getByRole("button", { name: "ดูทั้งหมด 100 คน" }).click();
  await expect(names(page)).toHaveCount(100);
  await names(page).nth(90).scrollIntoViewIfNeeded();
  const search = page.getByLabel("ค้นหาชื่อ");
  for (const inSight of [search, page.locator(".people-top .places")]) await expect(inSight).toBeInViewport({ ratio: 1 });
  await expect(page.locator(".people-top .places")).toHaveText("19:00–20:00 น.เต็มแล้ว100 จาก 100 คน2 คอร์ท");
  await search.fill("คนที่ 77.");
  await expect(names(page)).toHaveText([/คนที่ 77\./]);
});

test("AC-GS-018-1, 018-2 and 018-4: only the organizer opens the page", async ({ page }) => {
  const [organizer, player] = await members("ต้นลับ", "มายด์ลับ");
  const group = await makeGroup(organizer, { contact: "LINE: secret-contact", periods: [{ starts: "19:00", ends: "20:00", people: [player] }] });
  const path = `/groups/${group.id}/manage`;
  await page.goto(path);
  await expect(page).toHaveURL(`/login?next=${encodeURIComponent(path)}`);
  for (const who of [await member(), player]) {
    await enter(page, who);
    await page.goto(path);
    await expect(heading(page, /เฉพาะคนจัดก๊วน/)).toBeVisible();
    const sent = (await (await page.request.get(path)).text()) + (await (await page.request.get(path, { headers: { RSC: "1" } })).text());
    for (const secret of ["ต้นลับ", "secret-contact", organizer.id, group.name]) expect(sent).not.toContain(secret);
    await page.getByRole("link", { name: "ดูรายละเอียดก๊วน" }).click();
    await expect(page).toHaveURL(`/groups/${group.id}`);
  }
  for (const id of [randomUUID(), "nope"]) {
    await page.goto(`/groups/${id}/manage`);
    await expect(heading(page, "ไม่พบหน้านี้")).toBeVisible();
    await expect(page.getByRole("link", { name: "ดูรายละเอียดก๊วน" })).toHaveCount(0);
  }
});

test("AC-GS-022-1 and 022-2: copies the link of the group, and a guest who opens it sees no names", async ({ page, browser }) => {
  await page.addInitScript(() => {
    const clipboard = { writeText: async (text: string) => void ((window as unknown as { copied: string }).copied = text) };
    Object.defineProperty(navigator, "clipboard", { value: clipboard });
  });
  const [organizer] = await members("ต้นลับ");
  const group = await makeGroup(organizer, { contact: "LINE: secret-contact" });
  const link = `${test.info().project.use.baseURL}/groups/${group.id}`;
  const copied = () => page.evaluate(() => (window as unknown as { copied: string }).copied);
  await enter(page, organizer);
  for (const path of [`/groups/${group.id}?from=chat`, `/groups/${group.id}/manage`]) {
    await page.goto(path);
    await copyButton(page).click();
    const message = page.getByRole("status").getByText("คัดลอกลิงก์แล้ว");
    await expect(message).toBeVisible();
    expect(await copied()).toBe(link);
    await expect(message).toHaveCount(0); // leaves by itself
  }
  const guest = await (await browser.newContext()).newPage();
  await guest.goto(link);
  await expect(heading(guest, group.name)).toBeVisible();
  await expect(copyButton(guest)).toBeVisible();
  const html = await guest.content();
  for (const secret of ["ต้นลับ", "secret-contact"]) expect(html).not.toContain(secret);
  await guest.context().close();
});

test("AC-GS-022-3: when the browser refuses to copy, the link is there to copy by hand", async ({ page }) => {
  const organizer = await member();
  const group = await makeGroup(organizer);
  await enter(page, organizer);
  for (const refuse of [
    () => Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: () => Promise.reject(new Error("no")) } }),
    () => Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined }),
  ]) {
    await page.addInitScript(refuse);
    await page.goto(`/groups/${group.id}/manage`);
    await copyButton(page).click();
    const box = page.getByRole("dialog", { name: "คัดลอกให้ไม่ได้" });
    const address = box.getByLabel("เลือกลิงก์นี้แล้วคัดลอกเอง");
    await expect(address).toHaveValue(`${test.info().project.use.baseURL}/groups/${group.id}`);
    await expect(address).toBeFocused();
    expect(await address.evaluate((e: HTMLInputElement) => e.selectionEnd! - e.selectionStart!)).toBe((await address.inputValue()).length);
    await box.getByRole("button", { name: "ปิด" }).click();
    await expect(box).toBeHidden();
    await expect(copyButton(page)).toBeFocused();
    await expect(page.getByText("คัดลอกลิงก์แล้ว")).toHaveCount(0);
  }
});

test("AC-GS-022-4 and 021-1: after the start the organizer's page is only for reading, and the group keeps its button", async ({ page }) => {
  const [organizer, player] = await members("ต้น", "มายด์");
  const group = await makeGroup(organizer, { date: yesterday(), periods: [{ starts: "19:00", ends: "20:00", people: [player] }] });
  await enter(page, organizer);
  await page.goto(`/groups/${group.id}/manage`);
  await expect(page.getByText("ก๊วนนี้เริ่มแล้ว แก้ไขไม่ได้")).toBeVisible();
  await expect(names(page)).toHaveCount(2);
  await expect(copyButton(page)).toHaveCount(0);
  await expect(page.locator(".group-page").getByRole("button")).toHaveCount(0);
  await page.goto(`/groups/${group.id}`);
  await expect(copyButton(page)).toBeVisible();
});

test("AC-CS-018: long names fit every width, and the message stays above the menu", async ({ page }) => {
  const [me, other] = await members("A".repeat(30), "ชื่อยาวมาก".repeat(3));
  const data = {
    name: "ก".repeat(51), court: "ศูนย์ฝึกแบดมินตันตัวอย่างชื่อยาวมากสำหรับทดสอบการขึ้นบรรทัดใหม่บนมือถือ",
    periods: hours(20, 21, 22).map((p) => ({ ...p, courts: 999, capacity: 33 })),
  };
  const own = await makeGroup(me, { ...data, periods: data.periods.map((p) => ({ ...p, people: [other] })) });
  await makeGroup(other, { ...data, periods: data.periods.map((p) => ({ ...p, people: [me] })) });
  await enter(page, me);
  for (const path of ["/my-groups", "/my-groups?tab=organized", `/groups/${own.id}/manage`]) {
    await page.goto(path);
    await expect(page.locator(".my-group, .people li").first()).toBeVisible();
    await fits(page, ".my-groups, .groups-header .wrap, .group-page, .group-top .wrap");
  }
});

test("the organizer's page has two columns on a computer and one on a phone", async ({ page }) => {
  const organizer = await member();
  const group = await makeGroup(organizer);
  await enter(page, organizer);
  await page.goto(`/groups/${group.id}/manage`);
  await expect(heading(page, group.name)).toBeVisible();
  const [a, b] = [(await page.locator(".group-page > div").nth(0).boundingBox())!, (await page.locator(".group-page > div").nth(1).boundingBox())!];
  expect(a.y === b.y).toBe(isComputer(page));
  await page.getByRole("link", { name: "ดูหน้าก๊วน" }).click();
  await expect(page).toHaveURL(`/groups/${group.id}`);
});
