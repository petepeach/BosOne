// Joining and leaving the periods of a group, on its page.
import { expect, test, type Page } from "@playwright/test";
import { addDays, thaiToday } from "../lib/thai-date";
import { enter, makeGroup, members } from "./group-data";
import { isComputer, menu, pageWidth, tooSmall } from "./helpers";
import { db, field, otherBrowser } from "./people";

const SECRET = "LINE: secret-contact";
const button = (page: Page, name: string) => page.locator(".group-page").getByRole("button", { name, exact: true });
const box = (page: Page, time: string) => page.getByRole("checkbox", { name: time });
const row = (page: Page, time: string) => page.locator(".group-periods li", { hasText: time });
const names = (page: Page) => page.locator(".people li");
const question = (page: Page) => page.getByRole("dialog");
const two = (one: object = {}, other: object = {}) => ({
  contact: SECRET,
  periods: [{ starts: "19:00", ends: "20:00", capacity: 20, ...one }, { starts: "20:00", ends: "22:00", capacity: 40, ...other }],
});
/** A group of today. Its first period has started, and the other one starts just before midnight. */
const halfStarted = (people: { id: string }[] = [], later = people) => ({
  date: thaiToday(), contact: SECRET, periods: [{ starts: "00:00", ends: "23:58", people }, { starts: "23:58", ends: "24:00", people: later }],
});
/** How many are in each period */
const counts = async (group: { id: string }) =>
  (await db.from("group_periods").select("people:group_people(count)").eq("group_id", group.id).order("starts").throwOnError())
    .data!.map((p) => (p.people as unknown as { count: number }[])[0].count);
const fillUp = async (group: { id: string }, starts: string, people: { id: string }[]) => {
  const { data } = await db.from("group_periods").select("id").eq("group_id", group.id).eq("starts", starts).single().throwOnError();
  await db.from("group_people").insert(people.map(({ id }) => ({ period_id: data.id, user_id: id }))).throwOnError();
};
async function noNames(page: Page) {
  await expect(page.getByText("เข้าร่วมแล้วจึงเห็นรายชื่อและช่องทางติดต่อ")).toBeVisible();
  await expect(names(page)).toHaveCount(0);
  expect(await (await page.request.get(page.url())).text()).not.toContain("secret-contact");
}

test("AC-GS-009-1, 010-4, 011-1 to 011-3: joins a group with one period, leaves, and joins again", async ({ page }) => {
  const [organizer, me] = await members("ต้น", "มายด์");
  const group = await makeGroup(organizer, { contact: SECRET });
  await enter(page, me);
  await page.goto("/groups"); // kept by the browser, for the end of this test
  await page.locator(".group-card", { hasText: group.name }).click();
  await expect(page.getByRole("checkbox")).toHaveCount(0);
  await button(page, "เข้าร่วมก๊วน").click();
  await expect(page.locator(".note.good")).toHaveText("คุณอยู่ในก๊วนนี้แล้ว");
  await expect(page.locator(".note.good")).toBeFocused();
  await expect(row(page, "19:00")).toContainText("ว่าง 8 ที่2 จาก 10 คน");
  await expect(names(page)).toHaveText(["ตต้นคนจัดก๊วน", "มมายด์คุณ"]);
  await expect(page.locator(".group-contact")).toContainText(SECRET);
  await expect(menu(page)).toBeVisible();

  await button(page, "ยกเลิกการเข้าร่วม").click();
  await expect(question(page)).toContainText("ยกเลิกการเข้าร่วม?");
  await question(page).getByRole("button", { name: "ไม่ยกเลิก" }).click();
  await expect(question(page)).toBeHidden();
  expect(await counts(group)).toEqual([2]);
  await button(page, "ยกเลิกการเข้าร่วม").click();
  await question(page).getByRole("button", { name: "ยกเลิกการเข้าร่วม", exact: true }).click();
  await expect(row(page, "19:00")).toContainText("ว่าง 9 ที่1 จาก 10 คน");
  await noNames(page);
  await button(page, "เข้าร่วมก๊วน").click();
  await expect(names(page)).toHaveCount(2);
  expect(await counts(group)).toEqual([2]);
  await page.getByRole("button", { name: "กลับ" }).click();
  await expect(page.locator(".group-card", { hasText: group.name })).toContainText("2 จาก 10 คน");
});

test("AC-GS-027-1, 027-2, 027-4 and 027-9: chooses periods, one first and another one later", async ({ page }) => {
  const [organizer, me] = await members("ต้น", "มายด์");
  const group = await makeGroup(organizer, two());
  await enter(page, me);
  await page.goto(`/groups/${group.id}`);
  for (const time of ["19:00", "20:00–22:00"]) await expect(box(page, time)).not.toBeChecked();
  await expect(button(page, "เลือกช่วงที่จะไป")).toBeDisabled();
  await box(page, "19:00").check();
  await expect(button(page, "เข้าร่วม 1 ช่วง")).toBeEnabled();
  await box(page, "20:00–22:00").check();
  await expect(button(page, "เข้าร่วม 2 ช่วง")).toBeEnabled();
  await box(page, "20:00–22:00").uncheck();
  await button(page, "เข้าร่วม 1 ช่วง").click();
  await expect(page.locator(".note.good")).toHaveText("คุณอยู่ในก๊วนนี้แล้ว 1 ช่วง");
  await expect(row(page, "19:00")).toContainText("อยู่ในช่วงนี้");
  expect(await counts(group)).toEqual([2, 1]);

  await box(page, "20:00–22:00").check();
  await button(page, "เข้าร่วม 1 ช่วง").click();
  await expect(page.locator(".note.good")).toHaveText("คุณอยู่ในก๊วนนี้แล้ว 2 ช่วง");
  await expect(row(page, "19:00–20:00")).toContainText("2 จาก 20 คน");
  await expect(row(page, "20:00–22:00")).toContainText("2 จาก 40 คน");
  await expect(button(page, "ออกจากทุกช่วง")).toBeVisible();
});

test("AC-GS-027-2: joins two periods with one press", async ({ page }) => {
  const [organizer, me] = await members("ต้น", "มายด์");
  const group = await makeGroup(organizer, two());
  await enter(page, me);
  await page.goto(`/groups/${group.id}`);
  await box(page, "19:00").check();
  await box(page, "20:00–22:00").check();
  await button(page, "เข้าร่วม 2 ช่วง").click();
  await expect(row(page, "19:00")).toContainText("ว่าง 18 ที่");
  await expect(row(page, "20:00–22:00")).toContainText("ว่าง 38 ที่");
  await expect(names(page)).toHaveCount(2);
});

test("AC-GS-028-1, 028-2 and 028-5: leaves one period, then the last one", async ({ page }) => {
  const [organizer, me] = await members("ต้น", "มายด์");
  const group = await makeGroup(organizer, two({ people: [me] }, { people: [me] }));
  await enter(page, me);
  await page.goto(`/groups/${group.id}`);
  const leave = button(page, "ออกจากช่วงนี้ 19:00–20:00 น.");
  await leave.click();
  await expect(question(page).getByRole("heading")).toHaveText("ออกจากช่วง 19:00–20:00 น.?");
  await expect(question(page)).toContainText("คุณยังอยู่ในช่วง 20:00–22:00 น.");
  await page.keyboard.press("Escape");
  await expect(question(page)).toBeHidden();
  await expect(leave).toBeFocused();
  await leave.click();
  await question(page).getByRole("button", { name: "ไม่ออก" }).click();
  expect(await counts(group)).toEqual([2, 2]);
  await leave.click();
  await question(page).getByRole("button", { name: "ออกจากช่วงนี้" }).click();
  await expect(row(page, "19:00")).toContainText("1 จาก 20 คน");
  await expect(row(page, "20:00–22:00")).toContainText("2 จาก 40 คน");
  await expect(names(page)).toHaveCount(1); // the tab of the first period
  await expect(page.locator(".group-contact")).toContainText(SECRET);

  await button(page, "ออกจากช่วงนี้ 20:00–22:00 น.").click();
  await expect(question(page)).not.toContainText("คุณยังอยู่");
  await question(page).getByRole("button", { name: "ออกจากช่วงนี้" }).click();
  await expect(page.getByRole("heading", { name: "เลือกช่วงที่จะไป" })).toBeFocused();
  await noNames(page);
  expect(await counts(group)).toEqual([1, 1]);
  await expect(box(page, "19:00")).not.toBeChecked();
});

test("AC-GS-028-3, 028-4 and 027-7: when the first period has started", async ({ page }) => {
  const [organizer, me, other] = await members("ต้น", "มายด์", "อาร์ม");
  const group = await makeGroup(organizer, halfStarted([me]));
  await enter(page, me);
  await page.goto(`/groups/${group.id}`);
  await expect(row(page, "00:00")).toContainText("ช่วงนี้เริ่มแล้ว");
  await expect(row(page, "00:00").getByRole("button")).toHaveCount(0);
  await button(page, "ออกจากทุกช่วง").click();
  await expect(question(page)).toContainText("ออกจากทุกช่วง?");
  await question(page).getByRole("button", { name: "ออกจากทุกช่วง" }).click();
  await expect(row(page, "23:58–24:00")).toContainText("1 จาก 10 คน");
  await expect(names(page)).toHaveCount(2); // still in the one that started
  expect(await counts(group)).toEqual([2, 1]);

  await enter(page, other);
  await page.goto(`/groups/${group.id}`);
  await expect(page.getByRole("checkbox")).toHaveCount(1);
  await box(page, "23:58–24:00").check();
  await button(page, "เข้าร่วม 1 ช่วง").click();
  await expect(names(page)).toHaveCount(2);
  expect(await counts(group)).toEqual([2, 2]);
});

test("AC-GS-010-1, 010-2, 010-6 and 027-3: says why nobody can join", async ({ page }) => {
  const [organizer, me, other] = await members("ต้น", "มายด์", "อาร์ม");
  const full = await makeGroup(organizer, { periods: [{ starts: "19:00", ends: "20:00", capacity: 2, people: [other] }] });
  const allFull = await makeGroup(organizer, two({ capacity: 2, people: [other] }, { capacity: 2, people: [other] }));
  const oneFull = await makeGroup(organizer, two({ capacity: 2, people: [other] }));
  const started = await makeGroup(organizer, { date: thaiToday(), periods: [{ starts: "00:00", ends: "24:00", capacity: 2, people: [other] }] });
  const past = await makeGroup(organizer, { ...two({ people: [other] }), date: addDays(thaiToday(), -1) });
  await enter(page, me);
  for (const { id } of [full, allFull]) {
    await page.goto(`/groups/${id}`);
    await expect(button(page, "ก๊วนเต็มแล้ว")).toBeDisabled();
    await expect(page.getByRole("checkbox")).toHaveCount(0);
  }
  await page.goto(`/groups/${oneFull.id}`);
  await expect(row(page, "19:00")).toContainText("เต็มแล้ว");
  await expect(page.getByRole("checkbox")).toHaveCount(1);
  await expect(box(page, "20:00–22:00")).toBeEnabled();
  // Someone who is in reads only that it started, which comes first
  for (const who of [me, other]) {
    await enter(page, who);
    for (const { id } of [started, past]) {
      await page.goto(`/groups/${id}`);
      await expect(page.getByText("ก๊วนนี้เริ่มแล้ว เข้าร่วมไม่ได้")).toBeVisible();
      await expect(page.getByText("คุณอยู่ในก๊วนนี้แล้ว")).toHaveCount(0);
      await expect(page.locator(".group-join").getByRole("button")).toHaveCount(0);
    }
  }
});

test("AC-GS-009-3: two people press for the last place at the same moment", async ({ page, browser }) => {
  const [organizer, a, b] = await members("ต้น", "มายด์", "อาร์ม");
  const group = await makeGroup(organizer, { periods: [{ starts: "19:00", ends: "20:00", capacity: 2 }] });
  const second = await otherBrowser(browser);
  await enter(page, a);
  await enter(second, b);
  const pages = [page, second];
  for (const p of pages) {
    await p.goto(new URL(`/groups/${group.id}`, test.info().project.use.baseURL).href);
    await expect(button(p, "เข้าร่วมก๊วน")).toBeEnabled();
  }
  await Promise.all(pages.map((p) => button(p, "เข้าร่วมก๊วน").click()));
  await expect.poll(async () => (await Promise.all(pages.map((p) => names(p).count()))).sort()).toEqual([0, 2]);
  const late = (await names(page).count()) ? second : page;
  await expect(late.getByRole("alert").filter({ hasText: "มีคนเข้าร่วมก่อนพอดี ก๊วนเต็มแล้ว" })).toBeVisible();
  await expect(button(late, "ก๊วนเต็มแล้ว")).toBeDisabled();
  await expect(row(late, "19:00")).toContainText("2 จาก 2 คน");
  expect(await counts(group)).toEqual([2]);
  await second.context().close();
});

test("AC-GS-027-6: one of two chosen periods fills up first", async ({ page }) => {
  const [organizer, me, other] = await members("ต้น", "มายด์", "อาร์ม");
  const group = await makeGroup(organizer, two({ capacity: 2 }));
  await enter(page, me);
  await page.goto(`/groups/${group.id}`);
  await box(page, "19:00").check();
  await box(page, "20:00–22:00").check();
  await fillUp(group, "19:00", [other]);
  await button(page, "เข้าร่วม 2 ช่วง").click();
  await expect(page.getByRole("alert").filter({ hasText: "ช่วง 19:00–20:00 น. เต็มก่อนพอดี ยังไม่ได้เข้าร่วมช่วงไหน" })).toBeInViewport();
  expect(await counts(group)).toEqual([2, 1]);
  await expect(row(page, "19:00")).toContainText("เต็มแล้ว");
  await expect(box(page, "20:00–22:00")).toBeChecked();
  await button(page, "เข้าร่วม 1 ช่วง").click();
  await expect(page.locator(".note.good")).toHaveText("คุณอยู่ในก๊วนนี้แล้ว 1 ช่วง");
  await expect(page.getByRole("alert").filter({ hasText: "เต็มก่อนพอดี" })).toHaveCount(0);
  expect(await counts(group)).toEqual([2, 2]);
});

test("AC-GS-009-4 and 009-5: a second press, an old page and a lost answer never give a second place", async ({ page }) => {
  const [organizer, me] = await members("ต้น", "มายด์");
  const group = await makeGroup(organizer);
  await enter(page, me);
  await page.goto(`/groups/${group.id}`);
  const old = await page.context().newPage();
  await old.goto(`/groups/${group.id}`);
  // The request arrives, and the answer is lost on the way back
  await page.route(`**/groups/${group.id}`, async (route) => {
    await route.fetch();
    await route.abort();
  }, { times: 1 });
  await button(page, "เข้าร่วมก๊วน").click();
  await expect(page.getByRole("alert").filter({ hasText: "เข้าร่วมไม่สำเร็จ ลองอีกครั้ง" })).toBeVisible();
  expect(await counts(group)).toEqual([2]);
  for (const p of [page, old]) {
    await button(p, "เข้าร่วมก๊วน").dblclick();
    await expect(p.locator(".note.good")).toHaveText("คุณอยู่ในก๊วนนี้แล้ว");
    await expect(row(p, "19:00")).toContainText("2 จาก 10 คน");
  }
  expect(await counts(group)).toEqual([2]);
});

test("AC-GS-009-2, 027-11, AC-LG-011-2 and 012-2: a guest logs in first, and must press again", async ({ page }) => {
  const [organizer, me] = await members("ต้น", "มายด์");
  const group = await makeGroup(organizer, two());
  const logIn = async () => {
    await expect(page).toHaveURL(/\/login\?for=join/);
    await expect(page.getByText("เข้าสู่ระบบเพื่อเข้าร่วมก๊วน")).toBeVisible();
    await page.getByLabel("Username").fill(me.username);
    await page.getByLabel("รหัสผ่าน", { exact: true }).fill(me.password);
    await page.getByRole("button", { name: "เข้าสู่ระบบ" }).click();
  };
  await page.goto(`/groups/${group.id}`);
  await box(page, "20:00–22:00").check();
  await button(page, "เข้าร่วม 1 ช่วง").click();
  await logIn();
  await expect(box(page, "20:00–22:00")).toBeChecked();
  await expect(box(page, "19:00")).not.toBeChecked();
  await expect(page).toHaveURL(`/groups/${group.id}`);
  expect(await counts(group)).toEqual([1, 1]);
  await button(page, "เข้าร่วม 1 ช่วง").click();
  await expect(names(page).first()).toBeVisible();
  expect(await counts(group)).toEqual([1, 2]);

  // A login that ended while the page was open, in a group with one period
  const single = await makeGroup(organizer);
  await page.goto(`/groups/${single.id}`);
  await page.context().clearCookies();
  await button(page, "เข้าร่วมก๊วน").click();
  await logIn();
  await expect(button(page, "เข้าร่วมก๊วน")).toBeEnabled();
  await expect(page).toHaveURL(`/groups/${single.id}`);
  expect(await counts(single)).toEqual([1]);
});

test("AC-GS-010-7, 011-4, 011-5, 027-10, 028-4 and 028-6: orders sent past the screen change nothing", async ({ page }) => {
  const [organizer, me, other] = await members("ต้น", "มายด์", "อาร์ม");
  const idsOf = async (group: { id: string }) =>
    (await db.from("group_periods").select("id").eq("group_id", group.id).order("starts").throwOnError()).data!.map((p) => p.id as string);
  // Learns what the page sends, then sends the same with other values
  const normal = await makeGroup(organizer, { periods: [{ starts: "19:00", ends: "20:00" }] });
  await enter(page, me);
  await page.goto(`/groups/${normal.id}`);
  const caught = async (press: () => Promise<void>) => {
    const sent = page.waitForRequest((r) => r.method() === "POST" && Boolean(r.headers()["next-action"]));
    await press();
    return (await sent).headers()["next-action"];
  };
  const joining = await caught(() => button(page, "เข้าร่วมก๊วน").click());
  await button(page, "ยกเลิกการเข้าร่วม").click();
  const leaving = await caught(() => question(page).getByRole("button", { name: "ยกเลิกการเข้าร่วม", exact: true }).click());
  await expect(button(page, "เข้าร่วมก๊วน")).toBeEnabled();
  const order = (action: string, group: { id: string }, ...rest: unknown[]) =>
    page.request.post(`/groups/${group.id}`, {
      headers: { "next-action": action, "content-type": "text/plain;charset=UTF-8", origin: new URL(page.url()).origin },
      data: JSON.stringify([group.id, ...rest]),
    });
  expect((await order(joining, normal, await idsOf(normal), "")).ok()).toBe(true);
  expect(await counts(normal)).toEqual([2]); // so this way of sending does work

  const full = await makeGroup(organizer, two({ capacity: 2, people: [other] }));
  const half = await makeGroup(organizer, halfStarted([me]));
  const past = await makeGroup(organizer, { date: addDays(thaiToday(), -1), periods: [{ starts: "19:00", ends: "20:00" }] });
  for (const [group, periods] of [
    [full, await idsOf(full)], [full, []], [full, [(await idsOf(full))[1], (await idsOf(normal))[0]]], [past, await idsOf(past)],
  ] as const) {
    const before = await counts(group);
    await order(joining, group, periods, "1900");
    expect(await counts(group)).toEqual(before);
  }
  await order(leaving, half, (await idsOf(half))[0]);
  expect(await counts(half)).toEqual([2, 2]);
  await enter(page, organizer);
  for (const period of [null, ...(await idsOf(half))]) await order(leaving, half, period);
  expect(await counts(half)).toEqual([2, 2]);
});

test("AC-GS-007-5: the organizer gets the button to their page, and nothing to join or leave", async ({ page }) => {
  const [organizer] = await members("ต้น");
  const group = await makeGroup(organizer, two());
  await enter(page, organizer);
  await page.goto(`/groups/${group.id}`);
  await expect(page.getByRole("link", { name: "จัดการก๊วน" })).toBeVisible();
  await expect(page.getByRole("checkbox")).toHaveCount(0);
  await expect(page.locator(".group-join").getByRole("button")).toHaveCount(0);
});

test("AC-CS-018: fits every width, with the button in sight on a phone", async ({ page }, info) => {
  const [organizer, me] = await members("ต้น", "มายด์");
  const four = [18, 19, 20, 21].map((h) => ({ starts: `${h}:00`, ends: `${h + 1}:00`, courts: 9, capacity: 25 }));
  const group = await makeGroup(organizer, { periods: four, fee: 150, skill: "กลาง", contact: SECRET });
  await enter(page, me);
  await page.goto(`/groups/${group.id}`);
  await box(page, "18:00").check();
  const join = button(page, "เข้าร่วม 1 ช่วง");
  const fits = async (what: string) => {
    for (const width of [360, 768, 1023, 1024, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      expect(await pageWidth(page), `${what} at ${width}`).toBeLessThanOrEqual(width);
      expect(await tooSmall(page), `${what} at ${width}`).toEqual([]);
    }
  };
  await fits("choosing");
  await page.setViewportSize(info.project.use.viewport!);
  await page.evaluate(() => window.scrollTo(0, 0));
  if (!isComputer(page)) {
    await expect(join).toBeInViewport({ ratio: 1 });
    await expect(menu(page)).toHaveCount(0);
    // The end of the page is not under the button
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    const last = (await page.locator(".group-locked").boundingBox())!;
    expect(last.y + last.height).toBeLessThanOrEqual((await join.boundingBox())!.y);
  }
  await page.screenshot({ path: info.outputPath("choosing.png"), fullPage: true });
  await join.click();
  await expect(menu(page)).toBeVisible();
  await fits("joined");
  await page.setViewportSize(info.project.use.viewport!);
  const more = (await button(page, "เลือกช่วงที่จะไป").boundingBox())!;
  const last = (await page.locator(".group-periods li").last().boundingBox())!;
  expect(more.width).toBeCloseTo(last.width, 0);
  expect(more.y - last.y - last.height).toBeGreaterThanOrEqual(10);
  await button(page, "ออกจากช่วงนี้ 18:00–19:00 น.").click();
  await fits("asking");
  await page.setViewportSize(info.project.use.viewport!);
  await page.waitForTimeout(400);
  await page.screenshot({ path: info.outputPath("asking.png") });
});

test("AC-CS-018-5: with the keyboard only", async ({ page, browserName }) => {
  const [organizer, me] = await members("ต้น", "มายด์");
  const group = await makeGroup(organizer, two());
  await enter(page, me);
  await page.goto(`/groups/${group.id}`);
  const next = browserName === "webkit" ? "Alt+Tab" : "Tab"; // Safari skips buttons and boxes without Alt
  const go = async (target: ReturnType<typeof button>, key = next) => {
    for (let i = 0; i < 25 && !(await target.evaluate((e) => e === document.activeElement)); i++) await page.keyboard.press(key);
    await expect(target).toBeFocused();
  };
  await go(box(page, "19:00"));
  await page.keyboard.press("Space");
  await go(button(page, "เข้าร่วม 1 ช่วง"));
  await page.keyboard.press("Enter");
  await expect(page.locator(".note.good")).toBeFocused();
  await go(button(page, "ออกจากช่วงนี้ 19:00–20:00 น."));
  await page.keyboard.press("Enter");
  await go(question(page).getByRole("button", { name: "ออกจากช่วงนี้" }));
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "เลือกช่วงที่จะไป" })).toBeFocused();
  expect(await counts(group)).toEqual([1, 1]);
});

test("periods that were made again while the page was open: a message, and the next press works", async ({ page }) => {
  const [organizer, me] = await members("ต้น", "มายด์");
  const group = await makeGroup(organizer);
  await enter(page, me);
  await page.goto(`/groups/${group.id}`);
  await expect(button(page, "เข้าร่วมก๊วน")).toBeEnabled();
  await db.from("group_periods").delete().eq("group_id", group.id).throwOnError();
  await db.from("group_periods").insert({ group_id: group.id, starts: "18:00", ends: "19:00", courts: 1, capacity: 5 }).throwOnError();
  await button(page, "เข้าร่วมก๊วน").click();
  await expect(page.getByRole("alert").filter({ hasText: "เข้าร่วมไม่สำเร็จ ลองอีกครั้ง" })).toBeVisible();
  await expect(row(page, "18:00–19:00")).toBeVisible();
  await button(page, "เข้าร่วมก๊วน").click();
  await expect(page.locator(".note.good")).toBeVisible();
  expect(await counts(group)).toEqual([1]);
});

test("AC-LG-014-14: an account with a place in someone else's group is deleted only after leaving", async ({ page }) => {
  const [organizer, me] = await members("ต้น", "มายด์");
  const group = await makeGroup(organizer, two({ people: [me] }, { people: [me] }));
  const remove = async () => {
    await page.goto("/account/delete");
    await field(page, 'พิมพ์ "ลบบัญชี" เพื่อยืนยัน').fill("ลบบัญชี");
    await page.getByRole("button", { name: "ลบบัญชีของฉัน" }).click();
  };
  await enter(page, me);
  await remove();
  await expect(page.getByText("ยังลบบัญชีไม่ได้ เพราะคุณยังมีก๊วนที่จัดหรือลงชื่อไว้ ตอนนี้ยังไม่มีอะไรเปลี่ยน")).toBeVisible();
  expect(await counts(group)).toEqual([2, 2]);

  await page.goto(`/groups/${group.id}`); // still logged in, and still in the group
  await expect(page.locator(".note.good")).toBeVisible();
  for (const [time, left] of [["19:00–20:00", [1, 2]], ["20:00–22:00", [1, 1]]] as const) {
    await button(page, `ออกจากช่วงนี้ ${time} น.`).click();
    await question(page).getByRole("button", { name: "ออกจากช่วงนี้" }).click();
    await expect.poll(() => counts(group)).toEqual(left);
    await expect(question(page)).toBeHidden();
  }
  await remove();
  await expect(page).toHaveURL("/");
  expect((await db.from("profiles").select("id").eq("id", me.id).throwOnError()).data).toHaveLength(0);
  expect(await counts(group)).toEqual([1, 1]);
});

test("AC-GS-009-6: an Admin joins and leaves like everyone else", async ({ page }) => {
  const [organizer, admin] = await members("ต้น", "แอดมิน");
  await db.from("profiles").update({ is_admin: true }).eq("id", admin.id).throwOnError();
  const group = await makeGroup(organizer, { contact: SECRET });
  await enter(page, admin);
  await page.goto(`/groups/${group.id}`);
  await button(page, "เข้าร่วมก๊วน").click();
  await expect(row(page, "19:00")).toContainText("2 จาก 10 คน");
  await expect(names(page)).toHaveCount(2);
  await button(page, "ยกเลิกการเข้าร่วม").click();
  await question(page).getByRole("button", { name: "ยกเลิกการเข้าร่วม", exact: true }).click();
  await expect(row(page, "19:00")).toContainText("1 จาก 10 คน");
  expect(await counts(group)).toEqual([1]);
});
