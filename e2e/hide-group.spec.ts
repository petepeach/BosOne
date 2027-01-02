// An Admin hides a group. For everyone outside it, it does not exist any more.
import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { addDays, thaiToday } from "../lib/thai-date";
import { enter, makeGroup, members, type Member } from "./group-data";
import { pageWidth, tooSmall } from "./helpers";
import { db } from "./people";

const SECRET = "LINE: kuan-secret";
const [early, late] = [{ starts: "19:00", ends: "20:00" }, { starts: "20:00", ends: "22:00" }];
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const dialog = (page: Page) => page.getByRole("dialog");
const label = (page: Page) => page.getByText("ซ่อนอยู่", { exact: true });
const card = (page: Page, name: string) => page.locator(".group-card", { hasText: name });
const missing = (page: Page) => page.getByRole("heading", { name: "ไม่พบหน้านี้" });
const setAdmin = (who: Member, is_admin: boolean) => db.from("profiles").update({ is_admin }).eq("id", who.id).throwOnError();
const setHidden = (id: string, is_hidden: boolean) => db.from("groups").update({ is_hidden }).eq("id", id).throwOnError();
const isHidden = async (id: string) => (await db.from("groups").select("is_hidden").eq("id", id).single().throwOnError()).data.is_hidden;
const periodsOf = async (id: string) =>
  (await db.from("group_periods").select("id, people:group_people(user_id)").eq("group_id", id).order("starts").throwOnError()).data!;
const withAdmin = async (...others: string[]) => {
  const [admin, ...rest] = await members("แอดมิน", ...others);
  await setAdmin(admin, true);
  return [admin, ...rest];
};
const as = async (page: Page, who?: Member) => {
  await page.context().clearCookies();
  if (who) await enter(page, who);
};
const fits = async (page: Page) => {
  expect(await pageWidth(page)).toBe(page.viewportSize()!.width);
  expect(await tooSmall(page)).toEqual([]);
};

test("AC-GS-023-1 and 023-5: an Admin hides a group", async ({ page }) => {
  const [admin, organizer] = await withAdmin("ต้น");
  const { id, name } = await makeGroup(organizer, { contact: SECRET });
  await enter(page, admin);
  await page.goto(`/groups/${id}/manage`);
  await expect(label(page)).toHaveCount(0);
  await button(page, "ซ่อนก๊วน").click();
  await expect(dialog(page)).toHaveAccessibleName("ซ่อนก๊วนของต้น?");
  await expect(dialog(page)).toHaveAccessibleDescription("คนนอกก๊วนจะไม่เห็นก๊วนนี้ คนในก๊วนยังเปิดดูได้");
  await dialog(page).getByRole("button", { name: "ไม่ซ่อน" }).click();
  await expect(dialog(page)).toBeHidden();
  expect(await isHidden(id)).toBe(false);

  await button(page, "ซ่อนก๊วน").click();
  await dialog(page).getByRole("button", { name: "ซ่อนก๊วน" }).click();
  await expect(label(page)).toBeInViewport();
  await expect(page.locator(".hidden-box")).toBeFocused();
  await expect(page.getByText("คนนอกก๊วนไม่เห็นก๊วนนี้ คนในก๊วนยังเปิดดูได้")).toBeVisible();
  await expect(page).toHaveURL(`/groups/${id}/manage`);
  await expect(button(page, "ซ่อนก๊วน")).toHaveCount(0);
  await expect(button(page, "ยกเลิกก๊วน")).toBeVisible();
  await fits(page);
  await page.goto(`/groups/${id}`);
  await expect(label(page)).toBeVisible();
  await expect(button(page, "แสดงอีกครั้ง")).toHaveCount(0);
  await fits(page);
  await page.goto("/groups");
  await expect(card(page, name)).toContainText("ซ่อนอยู่");
  await fits(page);
});

test("AC-GS-023-1: for everyone outside it, a hidden group does not exist", async ({ page }) => {
  const [organizer, outsider] = await members("ต้น", "คนนอก");
  const { id, name } = await makeGroup(organizer, { contact: SECRET });
  await setHidden(id, true);
  for (const who of [undefined, outsider]) {
    await as(page, who);
    await page.goto("/groups");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(card(page, name)).toHaveCount(0);
    // Exactly what a group that never existed gives
    const answers = [];
    for (const group of [randomUUID(), id]) {
      const status = (await page.goto(`/groups/${group}`))!.status();
      await expect(missing(page)).toBeVisible();
      answers.push([status, await page.title(), await page.locator("main").innerText()]);
    }
    expect(answers[1]).toEqual(answers[0]);
  }
  for (const path of ["manage", "edit"]) { // not "only for the organizer", which would say that it exists
    await page.goto(`/groups/${id}/${path}`);
    await expect(missing(page)).toBeVisible();
  }
});

test("AC-GS-023-4: an Admin shows a group again", async ({ page }) => {
  const [admin, organizer] = await withAdmin("ต้น");
  const { id, name } = await makeGroup(organizer);
  await setHidden(id, true);
  await enter(page, admin);
  await page.goto(`/groups/${id}/manage`);
  await button(page, "แสดงอีกครั้ง").click();
  await expect(page.getByRole("status").getByText("แสดงก๊วนแล้ว")).toBeVisible();
  await expect(dialog(page)).toBeHidden(); // it does not ask
  await expect(label(page)).toHaveCount(0);
  await expect(button(page, "ซ่อนก๊วน")).toBeVisible();
  await expect(page.getByText("แสดงก๊วนแล้ว")).toHaveCount(0, { timeout: 6000 });
  await as(page);
  await page.goto("/groups");
  await expect(card(page, name)).toBeVisible();
  await page.goto(`/groups/${id}`);
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
});

test("AC-GS-023-1: nothing of a hidden group is sent to people outside it, on any page", async ({ page }) => {
  const [organizer, outsider, mind] = await members("ต้น", "คนนอก", "มายด์");
  const { id, name } = await makeGroup(organizer, { contact: SECRET, periods: [{ ...early, people: [mind] }] });
  const sent = async (path: string, rsc: boolean) =>
    (await page.request.get(path, { headers: rsc ? { rsc: "1" } : {}, maxRedirects: 5 })).text();
  await page.goto("/groups");
  expect(await sent("/groups", false)).toContain(name); // or the test would prove nothing
  await setHidden(id, true);
  for (const who of [undefined, outsider]) {
    await as(page, who);
    for (const path of ["/", "/groups", "/my-groups", `/groups/${id}`, `/groups/${id}/manage`, `/groups/${id}/edit`]) {
      for (const rsc of [false, true]) {
        const text = await sent(path, rsc);
        for (const secret of [name, SECRET, "มายด์"]) expect(text, `${path} ${rsc}`).not.toContain(secret);
      }
    }
  }
});

test("AC-GS-023-3 and 023-5: people in the group see everything as before, without the label", async ({ page }) => {
  const [organizer, mind, a] = await members("ต้น", "มายด์", "เอ");
  const { id, name } = await makeGroup(organizer, { contact: SECRET, periods: [{ ...early, people: [mind] }, { ...late, people: [a] }] });
  await setHidden(id, true);
  for (const who of [mind, organizer]) {
    await as(page, who);
    await page.goto("/groups");
    await expect(card(page, name)).toBeVisible();
    expect(await page.content()).not.toContain("ซ่อนอยู่");
    await page.goto(`/groups/${id}`);
    await expect(page.getByText("19:00–22:00 น.")).toBeVisible();
    await expect(page.getByText(SECRET)).toBeVisible();
    await expect(page.getByRole("list", { name: "รายชื่อ" }).getByRole("listitem")).toHaveCount(2);
    expect(await page.content()).not.toMatch(/ซ่อนอยู่|"hidden":true/);
  }
  await page.goto(`/groups/${id}/manage`);
  await expect(button(page, "ยกเลิกก๊วน")).toBeVisible();
  for (const text of ["ซ่อนก๊วน", "แสดงอีกครั้ง"]) await expect(button(page, text)).toHaveCount(0);
  expect(await page.content()).not.toMatch(/ซ่อนอยู่|"hidden":true/);
  await page.goto("/my-groups?tab=organized");
  await expect(page.locator(".my-group", { hasText: name })).toBeVisible();
});

test("AC-GS-023-6: someone who was taken out loses a hidden group from their own list, until it is shown again", async ({ page }) => {
  const [organizer, james] = await members("ต้น", "เจมส์");
  const { id, name } = await makeGroup(organizer, { periods: [early] });
  const [{ id: period }] = await periodsOf(id);
  await db.from("group_removed").insert({ id: randomUUID(), period_id: period, user_id: james.id }).throwOnError();
  await enter(page, james);
  const mine = page.locator(".my-group", { hasText: name });
  await page.goto("/my-groups");
  await expect(mine).toContainText("ถูกนำออก");
  await setHidden(id, true);
  await page.goto("/my-groups");
  await expect(page.getByText("คุณยังไม่ได้ลงชื่อก๊วนไหน")).toBeVisible();
  await expect(mine).toHaveCount(0);
  await page.goto(`/groups/${id}`);
  await expect(missing(page)).toBeVisible();
  await setHidden(id, false);
  await page.goto("/my-groups");
  await expect(mine).toContainText("ถูกนำออก");
});

test("AC-GS-023-1: a page that was open cannot join a group that was hidden meanwhile", async ({ page }) => {
  const [organizer, outsider] = await members("ต้น", "คนนอก");
  const { id } = await makeGroup(organizer);
  await enter(page, outsider);
  await page.goto(`/groups/${id}`);
  await expect(button(page, "เข้าร่วมก๊วน")).toBeEnabled();
  await setHidden(id, true);
  await button(page, "เข้าร่วมก๊วน").click();
  await expect(missing(page)).toBeVisible();
  expect((await periodsOf(id))[0].people).toEqual([{ user_id: organizer.id }]);
});

test("leaving the last period of a hidden group goes to the list, and Back does not return to it", async ({ page }) => {
  const [organizer, mind] = await members("ต้น", "มายด์");
  const { id, name } = await makeGroup(organizer, { periods: [{ ...early, people: [mind] }, { ...late, people: [mind] }] });
  await setHidden(id, true);
  await enter(page, mind);
  await page.goto("/my-groups");
  await page.locator(".my-group", { hasText: name }).click();
  await button(page, "ออกจากช่วงนี้ 19:00–20:00 น.").click();
  await dialog(page).getByRole("button", { name: "ออกจากช่วงนี้" }).click();
  await expect(page.getByText("คุณอยู่ในก๊วนนี้แล้ว 1 ช่วง")).toBeVisible();
  await button(page, "ออกจากช่วงนี้ 20:00–22:00 น.").click();
  await dialog(page).getByRole("button", { name: "ออกจากช่วงนี้" }).click();
  await expect(page).toHaveURL("/groups");
  await expect(page.getByRole("heading", { level: 1, name: "ก๊วนที่เปิดรับ" })).toBeVisible();
  await expect(card(page, name)).toHaveCount(0);
  await page.goBack();
  await expect(page).toHaveURL("/my-groups");
  await expect(page.getByText(name)).toHaveCount(0);
});

test("AC-GS-023-2: the order of an Admin's page does nothing when someone else sends it", async ({ page }) => {
  const [admin, organizer, mind, stranger] = await withAdmin("ต้น", "มายด์", "คนนอก");
  const { id } = await makeGroup(organizer, { periods: [{ ...early, people: [mind] }] });
  const sent: { headers: Record<string, string>; body: string }[] = [];
  await page.route(`**/groups/${id}/manage`, async (route) => {
    const request = route.request();
    if (request.method() !== "POST") return route.fallback();
    const headers = Object.entries(await request.allHeaders()).filter(([name]) => /^(next-|content-type|accept|origin)/.test(name));
    sent.push({ headers: Object.fromEntries(headers), body: request.postData()! });
    await route.abort();
  });
  await enter(page, admin);
  await page.goto(`/groups/${id}/manage`);
  await button(page, "ซ่อนก๊วน").click();
  await dialog(page).getByRole("button", { name: "ซ่อนก๊วน" }).click();
  await expect(page.getByText("ซ่อนก๊วนไม่สำเร็จ ลองอีกครั้ง")).toBeVisible();
  await setHidden(id, true);
  await page.reload();
  await button(page, "แสดงอีกครั้ง").click();
  await expect(page.getByText("แสดงก๊วนไม่สำเร็จ ลองอีกครั้ง")).toBeVisible();
  expect(sent).toHaveLength(2);

  const send = ({ headers, body }: (typeof sent)[number]) => page.request.post(`/groups/${id}/manage`, { headers, data: body, maxRedirects: 0 });
  for (const [order, before] of [[sent[0], false], [sent[1], true]] as const) {
    await setHidden(id, before);
    for (const who of [stranger, mind, organizer, undefined]) {
      await as(page, who);
      expect((await send(order)).status()).toBeLessThan(500);
      expect(await isHidden(id)).toBe(before);
    }
    await as(page, admin); // the same order does work for an Admin, so the test sends real ones
    await send(order);
    expect(await isHidden(id)).toBe(!before);
  }
});

test("an Admin who loses the rights while the page is open hides nothing", async ({ page }) => {
  const [admin, organizer] = await withAdmin("ต้น");
  const { id } = await makeGroup(organizer);
  await enter(page, admin);
  await page.goto(`/groups/${id}/manage`);
  await button(page, "ซ่อนก๊วน").click();
  await setAdmin(admin, false);
  await dialog(page).getByRole("button", { name: "ซ่อนก๊วน" }).click();
  await expect(page.getByRole("heading", { name: /เฉพาะคนจัดก๊วน/ })).toBeVisible();
  expect(await isHidden(id)).toBe(false);
});

test("an Admin hides the group they organize", async ({ page }) => {
  const [admin] = await withAdmin();
  const { id } = await makeGroup(admin);
  await enter(page, admin);
  await page.goto(`/groups/${id}/manage`);
  await button(page, "ซ่อนก๊วน").click();
  await expect(dialog(page)).toHaveAccessibleName("ซ่อนก๊วนนี้?");
  await dialog(page).getByRole("button", { name: "ซ่อนก๊วน" }).click();
  await expect(label(page)).toBeVisible();
  await expect(page.locator(".admin-box")).toHaveCount(0);
});

test("a hidden group that has started or was cancelled still has the label, without buttons", async ({ page }) => {
  const [admin, organizer] = await withAdmin("ต้น");
  const started = await makeGroup(organizer, { date: addDays(thaiToday(), -1) });
  const cancelled = await makeGroup(organizer);
  await db.from("groups").update({ cancelled_at: new Date().toISOString() }).eq("id", cancelled.id).throwOnError();
  await enter(page, admin);
  for (const { id } of [started, cancelled]) {
    await setHidden(id, true);
    await page.goto(`/groups/${id}/manage`);
    await expect(label(page)).toBeVisible();
    for (const name of ["ซ่อนก๊วน", "แสดงอีกครั้ง"]) await expect(button(page, name)).toHaveCount(0);
  }
});

test("AC-CS-018: the box and the label fit every width", async ({ page }) => {
  const [admin, organizer] = await withAdmin("W".repeat(30));
  const { id } = await makeGroup(organizer, { name: "W".repeat(50) });
  await setHidden(id, true);
  await enter(page, admin);
  for (const path of [`/groups/${id}`, `/groups/${id}/manage`, "/groups"]) {
    await page.goto(path);
    for (const width of [360, 768, 1023, 1024, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      await expect(label(page).first()).toBeVisible();
      expect(await pageWidth(page)).toBe(width);
    }
  }
});
