// An Admin opens and manages the group of someone else, and everyone else cannot.
import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { addDays, thaiToday } from "../lib/thai-date";
import { enter, makeGroup, members, organizerOf, type Member } from "./group-data";
import { pageWidth, tooSmall } from "./helpers";
import { db } from "./people";

const SECRET = "LINE: kuan-secret";
const [early, late] = [{ starts: "19:00", ends: "20:00" }, { starts: "20:00", ends: "22:00" }];
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const dialog = (page: Page) => page.getByRole("dialog");
const names = (page: Page) => page.getByRole("list", { name: "รายชื่อ" }).getByRole("listitem");
const box = (page: Page) => page.locator(".admin-box");
const setAdmin = (who: Member, is_admin: boolean) => db.from("profiles").update({ is_admin }).eq("id", who.id).throwOnError();
const withAdmin = async (...others: string[]) => {
  const [admin, ...rest] = await members("แอดมิน", ...others);
  await setAdmin(admin, true);
  return [admin, ...rest];
};
/** Everything of a group that could change */
const allOf = async (id: string) =>
  (await db.from("groups").select("*, group_guests(*), group_periods(*, group_people(*), group_removed(*))").eq("id", id).single().throwOnError()).data;
const fits = async (page: Page) => {
  expect(await pageWidth(page)).toBe(page.viewportSize()!.width);
  expect(await tooSmall(page)).toEqual([]);
};

test("AC-GS-005-5, 007-6, 008-4 and 009-6: sees names and the contact, and can also join", async ({ page }) => {
  const [admin, organizer, mind] = await withAdmin("ต้น", "มายด์");
  const { id, name } = await makeGroup(organizer, { contact: SECRET, periods: [{ ...early, people: [mind] }, late] });
  await enter(page, admin);
  await page.goto(`/groups/${id}`);
  await expect(box(page)).toContainText("ผู้ดูแลระบบจัดการก๊วนของ ต้น ได้");
  await expect(page.getByText(SECRET)).toBeVisible();
  await expect(names(page)).toHaveText([/ต้นคนจัดก๊วน/, /มายด์/]);
  await page.getByRole("tab", { name: /22:00/ }).click();
  await expect(names(page)).toHaveText([/ต้นคนจัดก๊วน/]);
  await fits(page);

  await page.getByRole("checkbox", { name: /22:00/ }).check();
  await button(page, "เข้าร่วม 1 ช่วง").click();
  await expect(page.getByText("คุณอยู่ในก๊วนนี้แล้ว 1 ช่วง")).toBeVisible();
  await expect(box(page)).toBeVisible();
  await page.goto("/my-groups"); // joined, and not organized
  await expect(page.locator(".my-group", { hasText: name })).toBeVisible();
  await page.goto("/my-groups?tab=organized");
  await expect(page.getByText("คุณยังไม่ได้จัดก๊วน")).toBeVisible();
  await page.goto(`/groups/${id}`);
  await button(page, "ออกจากช่วงนี้ 20:00–22:00 น.").click();
  await dialog(page).getByRole("button", { name: "ออกจากช่วงนี้" }).click();
  await expect(page.getByText("คุณอยู่ในก๊วนนี้แล้ว")).toHaveCount(0);
  await expect(page.getByText(SECRET)).toBeVisible();

  await box(page).getByRole("link", { name: "จัดการก๊วน" }).click();
  await expect(page).toHaveURL(`/groups/${id}/manage`);
});

test("AC-GS-018-5 to 018-7 and 018-9: adds, takes out and adds back people", async ({ page }) => {
  const [admin, organizer, mind] = await withAdmin("ต้น", "มายด์");
  const { id, name } = await makeGroup(organizer, { periods: [{ ...early, people: [mind] }] });
  await enter(page, admin);
  await page.goto(`/groups/${id}/manage`);
  await expect(box(page)).toContainText("กำลังจัดการก๊วนของ ต้น");
  await fits(page);
  await page.getByLabel("ชื่อที่ใช้เรียก").fill("ก้อง");
  await button(page, "เพิ่ม").click();
  await expect(names(page)).toHaveText([/ต้นคนจัดก๊วน$/, /มายด์/, /ก้องเพิ่มโดยพิมพ์ชื่อ/]);
  await expect(button(page, "นำต้นออก")).toHaveCount(0);
  await button(page, "นำมายด์ออก").click();
  await expect(dialog(page)).toHaveAccessibleDescription("มายด์จะเข้าร่วมเองอีกไม่ได้ จนกว่าคนจัดหรือผู้ดูแลระบบจะเพิ่มกลับ");
  await dialog(page).getByRole("button", { name: "นำมายด์ออก" }).click();
  await expect(names(page)).toHaveCount(2);
  await button(page, "เพิ่มมายด์กลับ").click();
  await expect(names(page)).toHaveCount(3);

  const group = (await allOf(id))!;
  expect(group.organizer_id).toBe(organizer.id);
  expect(JSON.stringify(group)).not.toContain(admin.id);
  for (const tab of ["", "?tab=organized"]) {
    await page.goto(`/my-groups${tab}`);
    await expect(page.locator(".no-groups")).toBeVisible();
    await expect(page.getByText(name)).toHaveCount(0);
  }
});

test("AC-GS-018-6, 018-8 and 018-9: edits, deletes and adds a period, and cancels", async ({ page }) => {
  const [admin, organizer, mind, a] = await withAdmin("ต้น", "มายด์", "เอ");
  const { id } = await makeGroup(organizer, { periods: [{ ...early, people: [mind, a] }, { ...late, people: [mind] }] });
  await enter(page, admin);
  await page.goto(`/groups/${id}/edit`);
  await expect(box(page)).toContainText("กำลังแก้ก๊วนของ ต้น");
  await expect(page.getByText("BOS ยังไม่ส่งแจ้งเตือน กรุณาบอกคนจัดและคนในก๊วนเอง")).toBeVisible();
  await expect(page.getByLabel("สนาม", { exact: true })).toHaveAccessibleDescription("คนจัดต้องจองสนามกับทางสนามเอง");
  await fits(page);
  const limit = (n: number) => page.getByRole("group", { name: `ช่วงที่ ${n}` }).getByLabel("รับได้กี่คน");
  for (const [typed, error] of [["1", "ต้องรับอย่างน้อย 2 คน รวมคนจัด"], ["2", "ตอนนี้มี 3 คน จำนวนสูงสุดต้องไม่ต่ำกว่า 3"]]) {
    await limit(1).fill(typed);
    await button(page, "บันทึก").click();
    await expect(limit(1)).toHaveAccessibleDescription(error);
  }
  await limit(1).fill("95");
  await button(page, "บันทึก").click();
  await expect(page.getByText("รวมทุกช่วงได้ไม่เกิน 100 ที่ ตอนนี้ 105 ที่")).toBeVisible();
  await limit(1).fill("4");
  await page.getByLabel("ชื่อก๊วน").fill("ชื่อใหม่");
  await button(page, "ลบช่วงนี้ ช่วงที่ 2").click();
  await button(page, "เพิ่มช่วงเวลา").click();
  const added = page.getByRole("group", { name: "ช่วงที่ 2" });
  await added.getByLabel("เวลาจบ").selectOption("21:00");
  await added.getByLabel("จำนวนคอร์ท").fill("1");
  await added.getByLabel("รับได้กี่คน").fill("6");
  await button(page, "บันทึก").click();
  await expect(dialog(page)).toHaveAccessibleName("ลบช่วง 20:00–22:00 น.?");
  await dialog(page).getByRole("button", { name: "ลบช่วง" }).click();
  await expect(page).toHaveURL(`/groups/${id}/manage?saved=1`);
  await expect(page.getByRole("heading", { level: 1, name: "ชื่อใหม่" })).toBeVisible();
  await expect(page.getByRole("tab", { name: /ถูกยกเลิก/ })).toBeVisible();
  await page.getByRole("tab", { name: /20:00–21:00/ }).click();
  await expect(names(page)).toHaveText([/ต้นคนจัดก๊วน/]); // the organizer is in the new period, not the Admin

  await button(page, "ยกเลิกก๊วน").click();
  await expect(dialog(page)).toHaveAccessibleName("ยกเลิกก๊วนของต้น?");
  await dialog(page).getByRole("button", { name: "ยกเลิกก๊วน", exact: true }).click();
  await expect(page.getByText("ยกเลิกก๊วนแล้ว อย่าลืมบอกคนจัดและคนในก๊วน")).toBeVisible();
  await expect(page.getByText("ก๊วนนี้ถูกยกเลิกแล้ว เปิดกลับไม่ได้")).toBeVisible();
  expect((await allOf(id))!.organizer_id).toBe(organizer.id);
  await page.goto(`/groups/${id}`);
  await expect(names(page).first()).toContainText("ต้น"); // still sees everything
});

test("AC-GS-018-8: a group that has started is only for reading, for an Admin too", async ({ page }) => {
  const [admin, organizer, mind] = await withAdmin("ต้น", "มายด์");
  const { id } = await makeGroup(organizer, { contact: SECRET, date: addDays(thaiToday(), -1), periods: [{ ...early, people: [mind] }] });
  await enter(page, admin);
  await page.goto(`/groups/${id}/edit`);
  await expect(page).toHaveURL(`/groups/${id}/manage`);
  await expect(page.getByText("ก๊วนนี้เริ่มแล้ว แก้ไขไม่ได้")).toBeVisible();
  await expect(names(page)).toHaveCount(2);
  for (const name of [/^นำ/, /ยกเลิกก๊วน/, /^เพิ่ม/]) await expect(page.getByRole("button", { name })).toHaveCount(0);
});

test("an Admin who organizes a group sees it like every organizer", async ({ page }) => {
  const [admin] = await withAdmin();
  const { id, name } = await makeGroup(admin);
  await enter(page, admin);
  for (const path of ["", "/manage", "/edit"]) {
    await page.goto(`/groups/${id}${path}`);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(box(page)).toHaveCount(0);
  }
  await expect(page.getByText("คุณต้องจองสนามกับทางสนามเอง")).toBeVisible();
  await page.goto("/my-groups?tab=organized");
  await expect(page.locator(".my-group", { hasText: name })).toBeVisible();
});

test("an Admin who loses the rights while a page is open can do nothing more", async ({ page }) => {
  const [admin, organizer, mind] = await withAdmin("ต้น", "มายด์");
  const { id } = await makeGroup(organizer, { contact: SECRET, periods: [{ ...early, people: [mind] }] });
  await enter(page, admin);
  const refused = page.getByRole("heading", { name: /เฉพาะคนจัดก๊วน/ });
  const tries: [path: string, act: () => Promise<void>][] = [
    ["manage", async () => {
      await page.getByLabel("ชื่อที่ใช้เรียก").fill("ก้อง");
      await button(page, "เพิ่ม").click();
    }],
    ["manage", async () => {
      await button(page, "นำมายด์ออก").click();
      await dialog(page).getByRole("button", { name: "นำมายด์ออก" }).click();
    }],
    ["manage", async () => {
      await button(page, "ยกเลิกก๊วน").click();
      await dialog(page).getByRole("button", { name: "ยกเลิกก๊วน", exact: true }).click();
    }],
    ["edit", async () => {
      await page.getByLabel("ชื่อก๊วน").fill("ของฉัน");
      await button(page, "บันทึก").click();
    }],
  ];
  const before = await allOf(id);
  for (const [path, act] of tries) {
    await setAdmin(admin, true);
    await page.goto(`/groups/${id}/${path}`);
    await expect(box(page)).toBeVisible();
    await setAdmin(admin, false);
    await act();
    await expect(refused).toBeVisible();
    await expect(page.getByText("มายด์")).toHaveCount(0);
  }
  expect(await allOf(id)).toEqual(before);
  await page.goto(`/groups/${id}`);
  await expect(page.getByText(SECRET)).toHaveCount(0);
});

test("AC-GS-018-3: what an Admin's page sends changes nothing when someone else sends it", async ({ page }) => {
  const [admin, organizer, mind, other, stranger] = await withAdmin("ต้น", "มายด์", "คนจัดอื่น", "คนนอก");
  await makeGroup(other);
  const { id } = await makeGroup(organizer, { periods: [{ ...early, people: [mind] }] });
  const before = await allOf(id);
  const sent: { url: string; headers: Record<string, string>; body: string }[] = [];
  // Catches the real orders of every button, without letting them through
  await page.route(`**/groups/${id}/**`, async (route) => {
    const request = route.request();
    if (request.method() !== "POST") return route.fallback();
    sent.push({ url: request.url(), headers: await request.allHeaders(), body: request.postData()! });
    await route.abort();
  });
  await enter(page, admin);
  await page.goto(`/groups/${id}/manage`);
  await page.getByLabel("ชื่อที่ใช้เรียก").fill("ก้อง");
  await button(page, "เพิ่ม").click();
  await expect.poll(() => sent.length).toBe(1);
  await expect(button(page, "เพิ่ม")).toHaveAttribute("aria-disabled", "false");
  await button(page, "นำมายด์ออก").click();
  await dialog(page).getByRole("button", { name: "นำมายด์ออก" }).click();
  await expect.poll(() => sent.length).toBe(2);
  await expect(dialog(page)).toBeHidden();
  await button(page, "ยกเลิกก๊วน").click();
  await dialog(page).getByRole("button", { name: "ยกเลิกก๊วน", exact: true }).click();
  await expect.poll(() => sent.length).toBe(3);
  await page.goto(`/groups/${id}/edit`);
  await page.getByLabel("ชื่อก๊วน").fill("ของฉัน");
  await button(page, "บันทึก").click();
  await expect.poll(() => sent.length).toBe(4);

  const send = async (who?: Member) => {
    await page.context().clearCookies();
    if (who) await enter(page, who);
    for (const { url, headers, body } of sent) {
      const kept = Object.fromEntries(Object.entries(headers).filter(([name]) => /^(next-|content-type|accept|origin)/.test(name)));
      const answer = await page.request.post(url, { headers: kept, data: body, maxRedirects: 0 });
      expect(answer.status()).toBeLessThan(500);
      if (who !== mind) expect(await answer.text()).not.toContain("มายด์"); // who is in the group may read it
    }
  };
  for (const who of [stranger, other, mind, undefined]) {
    await send(who);
    expect(await allOf(id)).toEqual(before);
  }
  await page.context().clearCookies();
  await enter(page, admin);
  const { url, headers, body } = sent[0]; // the same order does work for an Admin, so the test sends real ones
  await page.request.post(url, { headers: Object.fromEntries(Object.entries(headers).filter(([name]) => /^(next-|content-type|accept|origin)/.test(name))), data: body });
  expect(JSON.stringify(await allOf(id))).toContain("ก้อง");
});

test("an Admin and the organizer change one group at the same moment, and both count", async ({}, info) => {
  test.skip(info.project.name !== "chrome-computer", "no browser in here, so once is enough");
  const [admin, organizer, ...people] = await withAdmin("ต้น", "เอ", "บี", "ซี");
  for (let round = 0; round < 15; round++) {
    const { id } = await makeGroup(organizer, { periods: [{ ...early, capacity: 4 }] });
    const period = (await allOf(id))!.group_periods[0].id;
    const add = (p_user: string) => db.rpc("add_guest", { p_user, p_group: id, p_guest: randomUUID(), p_name: "ก้อง", p_periods: [period] }).throwOnError();
    const sends = [() => add(admin.id), () => add(organizerOf(id)), ...people.map((who) => () => db.rpc("join_group", { p_user: who.id, p_group: id, p_periods: [period] }).throwOnError())];
    const answers = await Promise.all(sends.map((send) => send()));
    expect(answers.filter(({ data }) => !(data as unknown[]).length)).toHaveLength(3);
    expect((await allOf(id))!.group_periods[0].group_people).toHaveLength(4);
  }
});

test("AC-CS-018: the box with a long name fits every width", async ({ page }) => {
  const [admin, organizer] = await withAdmin("W".repeat(30));
  const { id } = await makeGroup(organizer);
  await enter(page, admin);
  for (const path of ["", "/manage", "/edit"]) {
    await page.goto(`/groups/${id}${path}`);
    for (const width of [360, 768, 1023, 1024, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      await expect(box(page)).toContainText("W".repeat(30));
      expect(await pageWidth(page)).toBe(width);
    }
  }
});
