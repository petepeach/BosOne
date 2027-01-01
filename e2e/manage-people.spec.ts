// The organizer adds people by name, takes them out and adds them back, and what those people see.
import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { addDays, thaiToday } from "../lib/thai-date";
import { enter, makeGroup, members, organizerOf } from "./group-data";
import { pageWidth, tooSmall } from "./helpers";
import { db, member } from "./people";

const NAME = "ชื่อที่ใช้เรียก";
const BLOCKED = "เข้าร่วมก๊วนนี้เองอีกไม่ได้";
const GROUP_FULL = "ก๊วนเต็มแล้ว นำคนออกหรือเพิ่มจำนวนสูงสุดก่อน";
const [early, late] = [{ starts: "19:00", ends: "20:00" }, { starts: "20:00", ends: "22:00" }];
const names = (page: Page) => page.getByRole("list", { name: "รายชื่อ" }).getByRole("listitem");
const removed = (page: Page) => page.getByRole("list", { name: "นำออกแล้ว" }).getByRole("listitem");
const places = (page: Page) => page.locator(".people-top .places small").first();
const addButton = (page: Page) => page.getByRole("button", { name: "เพิ่ม", exact: true });
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const dialog = (page: Page) => page.getByRole("dialog");
const tab = (page: Page, name: string) => page.getByRole("tab", { name });
const type = async (page: Page, name: string) => {
  await page.getByLabel(NAME).fill(name);
  await addButton(page).click();
};
/** Opens the page of the organizer. */
const manage = async (page: Page, organizer: Parameters<typeof enter>[1], id: string) => {
  await enter(page, organizer);
  await page.goto(`/groups/${id}/manage`);
};
const typed = async (group: string, name: string, ...nth: number[]) => {
  const { data } = await db.from("group_periods").select("id").eq("group_id", group).order("starts").throwOnError();
  await db.rpc("add_guest", { p_user: organizerOf(group), p_group: group, p_guest: randomUUID(), p_name: name, p_periods: nth.map((i) => data![i].id) }).throwOnError();
};

test("AC-GS-014-1 to 014-4, 013-1 and 017-1: adds names until the group is full", async ({ page }) => {
  const [organizer] = await members("ต้น");
  const { id } = await makeGroup(organizer, { periods: [{ ...early, capacity: 4 }] });
  await manage(page, organizer, id);
  await expect(page.getByText("ยังไม่มีคนอื่นลงชื่อ")).toBeVisible();
  await expect(page.getByRole("checkbox")).toHaveCount(0); // one period: nothing to choose
  for (const [name, error] of [["", "ใส่ชื่อที่ใช้เรียก"], ["   ", "ใส่ชื่อที่ใช้เรียก"], ["ก".repeat(31), "ชื่อยาวได้ไม่เกิน 30 ตัว"]]) {
    await type(page, name);
    await expect(page.getByLabel(NAME)).toHaveAccessibleDescription(error);
    await expect(page.getByLabel(NAME)).toBeFocused();
  }
  await expect(names(page)).toHaveCount(1);

  await type(page, " พี่ก้อง ");
  await expect(names(page)).toHaveText([/ต้นคุณ \(คนจัดก๊วน\)/, /พี่ก้องคุณเพิ่มชื่อเอง/]);
  await expect(places(page)).toHaveText("2 จาก 4 คน");
  await expect(page.getByRole("status").getByText("เพิ่มชื่อแล้ว")).toBeVisible();
  await expect(page.getByLabel(NAME)).toHaveValue("");
  await expect(page.getByLabel(NAME)).toBeFocused(); // ready for the next name
  await expect(page.getByText("อยู่แล้ว")).toHaveCount(0);

  await page.getByLabel(NAME).fill("พี่ก้อง");
  await page.keyboard.press("Enter");
  await expect(page.getByText("เพิ่มแล้ว แต่ในก๊วนมีชื่อ พี่ก้อง อยู่แล้ว")).toBeVisible();
  await expect(names(page)).toHaveCount(3);
  await type(page, "ก".repeat(30));
  await expect(places(page)).toHaveText("4 จาก 4 คน");
  await expect(page.getByText(GROUP_FULL)).toBeVisible();
  await expect(page.getByLabel(NAME)).toBeDisabled();
  await expect(addButton(page)).toBeDisabled();
});

test("AC-GS-015-1 to 015-4, 016-1, 016-2, 010-5 and 012-2: out of a group with one period, and back", async ({ page, browser }) => {
  const [organizer, mind, friend] = await members("ต้น", "มายด์", "เจมส์");
  const group = await makeGroup(organizer, { contact: "LINE: secret-contact", periods: [{ ...early, capacity: 3, people: [mind] }] });
  await manage(page, organizer, group.id);
  await expect(names(page).first().getByRole("button")).toHaveCount(0);
  await expect(page.getByText("นำออกแล้ว")).toHaveCount(0); // AC-GS-013-3
  const ask = button(page, "นำมายด์ออก").and(page.locator(".people *"));
  await ask.click();
  await expect(dialog(page)).toHaveAccessibleName("นำมายด์ออกจากก๊วน?");
  await expect(dialog(page)).toHaveAccessibleDescription("มายด์จะเข้าร่วมเองอีกไม่ได้ จนกว่าคุณจะเพิ่มกลับ");
  await expect(dialog(page).getByRole("radio")).toHaveCount(0);
  await dialog(page).getByRole("button", { name: "ไม่นำออก" }).click();
  await expect(dialog(page)).toBeHidden();
  await expect(ask).toBeFocused();
  await ask.click();
  await page.keyboard.press("Escape");
  await expect(names(page)).toHaveCount(2);
  await ask.click();
  await dialog(page).getByRole("button", { name: "นำมายด์ออก" }).click();
  await expect(removed(page)).toHaveText([new RegExp(`มายด์${BLOCKED}`)]);
  await expect(names(page)).toHaveCount(1);
  await expect(places(page)).toHaveText("1 จาก 3 คน");
  await expect(page.getByRole("heading", { name: "คนในก๊วน 1 คน" })).toBeFocused();

  // What the person sees now. AC-GS-005-2 and 008-2: no names and no contact, also not in what is sent
  const theirs = await (await browser.newContext({ baseURL: test.info().project.use.baseURL })).newPage();
  await enter(theirs, mind);
  await theirs.goto("/my-groups");
  await expect(theirs.locator(".my-group", { hasText: group.name }).locator(".my-period")).toHaveText(["19:00–20:00 น. ถูกนำออก"]);
  await theirs.locator(".my-group", { hasText: group.name }).click();
  await expect(theirs.getByText("คุณถูกนำออกจากก๊วนนี้ ต้องให้คนจัดหรือผู้ดูแลระบบเพิ่มกลับ")).toBeVisible();
  await expect(theirs.getByRole("button", { name: /เข้าร่วม/ })).toHaveCount(0);
  const sent = (await (await theirs.request.get(`/groups/${group.id}`)).text()) + (await (await theirs.request.get(`/groups/${group.id}`, { headers: { RSC: "1" } })).text());
  for (const secret of ["ต้น<", '"ต้น"', "secret-contact", organizer.id]) expect(sent).not.toContain(secret);

  await button(page, "เพิ่มมายด์กลับ").click();
  await expect(names(page)).toHaveCount(2);
  await expect(removed(page)).toHaveCount(0);
  await expect(page.getByRole("status").getByText("เพิ่มกลับแล้ว")).toBeVisible();
  await theirs.reload();
  await expect(theirs.getByText("คุณอยู่ในก๊วนนี้แล้ว")).toBeVisible();
  await expect(theirs.getByText("secret-contact")).toBeVisible();
  await theirs.context().close();

  // Full: nobody can be added back
  await ask.click();
  await dialog(page).getByRole("button", { name: "นำมายด์ออก" }).click();
  await expect(removed(page)).toHaveCount(1);
  await type(page, "เอ");
  await expect(names(page)).toHaveCount(2);
  const period = (await db.from("group_periods").select("id").eq("group_id", group.id).single().throwOnError()).data!;
  await db.rpc("join_group", { p_user: friend.id, p_group: group.id, p_periods: [period.id] }).throwOnError();
  // The page is old now, so the button still works, and the answer is no
  await button(page, "เพิ่มมายด์กลับ").click();
  await expect(page.getByRole("alert").getByText(GROUP_FULL)).toBeVisible();
  await expect(button(page, "เพิ่มมายด์กลับ")).toBeDisabled();
  await expect(names(page)).toHaveCount(3);
});

test("AC-GS-015-6: a typed name has a shorter question, with one period and with several", async ({ page }) => {
  const [organizer] = await members("ต้น");
  const one = await makeGroup(organizer);
  const two = await makeGroup(organizer, { periods: [early, late] });
  await typed(one.id, "ก้อง", 0);
  await typed(two.id, "ก้อง", 0, 1);
  await manage(page, organizer, one.id);
  await button(page, "นำก้องออก").click();
  await expect(dialog(page)).toHaveAccessibleName("นำก้องออกจากก๊วน?");
  await expect(dialog(page)).toHaveAccessibleDescription("คุณเพิ่มกลับได้ภายหลัง");
  await dialog(page).getByRole("button", { name: "นำก้องออก" }).click();
  await expect(removed(page)).toHaveText([/ก้องคุณเพิ่มชื่อเอง/]);
  await page.goto(`/groups/${two.id}/manage`);
  await button(page, "นำก้องออก").click();
  await expect(dialog(page)).toHaveAccessibleName("นำก้องออกจากช่วงไหน?");
  await expect(dialog(page)).toHaveAccessibleDescription("คุณเพิ่มกลับได้ภายหลัง");
});

test("AC-GS-029-1 to 029-3: adds a name to the periods that are ticked", async ({ page }) => {
  const [organizer] = await members("ต้น");
  const { id } = await makeGroup(organizer, { periods: [{ ...early, capacity: 3 }, { ...late, capacity: 9 }] });
  await manage(page, organizer, id);
  const [first, second] = [page.getByRole("checkbox", { name: /19:00–20:00/ }), page.getByRole("checkbox", { name: /20:00–22:00/ })];
  await expect(first).toBeChecked();
  await expect(second).not.toBeChecked();
  await tab(page, "20:00–22:00").click();
  await expect(first).not.toBeChecked(); // follows the tab until the organizer chooses
  await expect(second).toBeChecked();
  await second.uncheck();
  await type(page, "ก้อง");
  await expect(page.getByText("เลือกอย่างน้อย 1 ช่วง")).toBeVisible();
  await first.check();
  await second.check();
  await expect(page.getByText("เลือกอย่างน้อย 1 ช่วง")).toHaveCount(0);
  await addButton(page).click();
  await expect(page.getByRole("tab")).toHaveText(["19:00–20:002/3 คน", "20:00–22:002/9 คน"]);
  await expect(names(page).last()).toHaveText(/ก้องคุณเพิ่มชื่อเอง/);

  await first.check();
  await type(page, "เอ");
  await expect(page.getByRole("tab").first()).toHaveText("19:00–20:003/3 คน");
  await expect(first).toHaveCount(0);
  await expect(page.locator(".add-person li").first()).toHaveText("19:00–20:00 น.ช่วงนี้เต็มแล้ว นำคนออกหรือเพิ่มจำนวนสูงสุดก่อน");
  await type(page, "บี");
  await expect(page.getByRole("tab")).toHaveText(["19:00–20:003/3 คน", "20:00–22:004/9 คน"]);
});

test("AC-GS-017-2: a place that went to someone else a moment ago", async ({ page }) => {
  const [organizer, other] = await members("ต้น", "มายด์");
  const { id } = await makeGroup(organizer, { periods: [{ ...early, capacity: 2 }, late] });
  await manage(page, organizer, id);
  await page.getByRole("checkbox", { name: /20:00–22:00/ }).check();
  const { data } = await db.from("group_periods").select("id").eq("group_id", id).order("starts").throwOnError();
  await db.rpc("join_group", { p_user: other.id, p_group: id, p_periods: [data![0].id] }).throwOnError();
  await type(page, "ก้อง");
  await expect(page.getByText("ช่วง 19:00–20:00 น. เต็มก่อนพอดี ยังไม่ได้เพิ่มช่วงไหน")).toBeVisible();
  await expect(page.getByLabel(NAME)).toHaveValue("ก้อง"); // kept, with the other period still ticked
  await expect(page.getByRole("tab")).toHaveText(["19:00–20:002/2 คน", "20:00–22:001/10 คน"]);
  await addButton(page).click();
  await expect(page.getByRole("tab").last()).toHaveText("20:00–22:002/10 คน");
});

test("AC-GS-029-4 to 029-6, 029-9, 027-8 and 012-7: out of one period or all, and back in another", async ({ page, browser }) => {
  const [organizer, mind] = await members("ต้น", "มายด์");
  const group = await makeGroup(organizer, {
    contact: "LINE: secret-contact", periods: [{ ...early, people: [mind] }, { ...late, people: [mind] }, { starts: "22:00", ends: "23:00" }],
  });
  const theirs = await (await browser.newContext({ baseURL: test.info().project.use.baseURL })).newPage();
  await enter(theirs, mind);
  await manage(page, organizer, group.id);
  await button(page, "นำมายด์ออก").click();
  await expect(dialog(page)).toHaveAccessibleName("นำมายด์ออกจากช่วงไหน?");
  await expect(dialog(page)).toHaveAccessibleDescription("มายด์จะเข้าร่วมก๊วนนี้เองอีกไม่ได้ จนกว่าคุณจะเพิ่มกลับ");
  await expect(dialog(page).getByRole("radio", { name: "เฉพาะ 19:00–20:00 น." })).toBeChecked();
  await dialog(page).getByRole("button", { name: "นำมายด์ออก" }).click();
  await expect(page.getByRole("tab")).toHaveText(["19:00–20:001/10 คน", "20:00–22:002/10 คน", "22:00–23:001/10 คน"]);
  await expect(page.getByRole("heading", { name: "นำออกจากช่วงนี้แล้ว 1 คน" })).toBeVisible();

  const notice = theirs.getByText("คุณถูกนำออกจากช่วง 19:00–20:00 น. จึงเข้าร่วมช่วงอื่นเองไม่ได้ ต้องให้คนจัดหรือผู้ดูแลระบบเพิ่มกลับ");
  await theirs.goto(`/groups/${group.id}`);
  await expect(notice).toBeVisible();
  await expect(theirs.getByText("คุณอยู่ในก๊วนนี้แล้ว 1 ช่วง")).toBeVisible();
  await expect(theirs.getByRole("checkbox")).toHaveCount(0);
  await expect(theirs.getByText("secret-contact")).toBeVisible(); // still in the later period
  await theirs.goto("/my-groups");
  await expect(theirs.locator(".my-group", { hasText: group.name }).locator(".my-period"))
    .toHaveText(["19:00–20:00 น. ถูกนำออก", "20:00–22:00 น. อยู่ในช่วงนี้"]);

  await tab(page, "20:00–22:00").click();
  await button(page, "นำมายด์ออก").click();
  await dialog(page).getByRole("radio", { name: "ทุกช่วงที่ยังไม่เริ่ม" }).check();
  await dialog(page).getByRole("button", { name: "นำมายด์ออก" }).click();
  await expect(page.getByRole("tab")).toHaveText(["19:00–20:001/10 คน", "20:00–22:001/10 คน", "22:00–23:001/10 คน"]);
  await theirs.goto(`/groups/${group.id}`);
  await expect(theirs.getByText("คุณถูกนำออกจากช่วง 19:00–20:00 น. และ 20:00–22:00 น.")).toBeVisible();
  await expect(theirs.getByText("secret-contact")).toHaveCount(0);

  await button(page, "เพิ่มมายด์กลับ").click();
  await expect(dialog(page)).toHaveAccessibleName("เพิ่มมายด์กลับในช่วงไหน?");
  await expect(dialog(page).locator("li")).toHaveText(["19:00–20:00 น. ว่าง 9 ที่", "20:00–22:00 น. ว่าง 9 ที่", "22:00–23:00 น. ว่าง 9 ที่"]);
  await expect(dialog(page).getByRole("radio", { name: /20:00–22:00/ })).toBeChecked();
  await dialog(page).getByRole("radio", { name: /22:00–23:00/ }).check();
  await dialog(page).getByRole("button", { name: "เพิ่มกลับ" }).click();
  await expect(page.getByRole("tab").last()).toHaveText("22:00–23:002/10 คน");
  await theirs.reload();
  await expect(notice).toHaveCount(0);
  await theirs.getByRole("checkbox", { name: /19:00–20:00/ }).check();
  await theirs.getByRole("button", { name: "เข้าร่วม 1 ช่วง" }).click();
  await expect(theirs.getByText("คุณอยู่ในก๊วนนี้แล้ว 2 ช่วง")).toBeVisible();
  await theirs.goto("/my-groups");
  await expect(theirs.locator(".my-group", { hasText: group.name }).locator(".my-period"))
    .toHaveText(["19:00–20:00 น. อยู่ในช่วงนี้", "20:00–22:00 น. ถูกนำออก", "22:00–23:00 น. อยู่ในช่วงนี้"]);
  await theirs.context().close();
});

test("AC-GS-029-7, 029-10 and 021-1: a period that has started is only for reading, the later one is not", async ({ page }) => {
  const [organizer, mind, james] = await members("ต้น", "มายด์", "เจมส์");
  const { id } = await makeGroup(organizer, {
    date: thaiToday(), periods: [{ starts: "00:00", ends: "23:58", people: [mind] }, { starts: "23:58", ends: "24:00", people: [mind] }],
  });
  const { data } = await db.from("group_periods").select("id").eq("group_id", id).order("starts").throwOnError();
  // Taken out of the first period before it started
  await db.from("group_removed").insert({ id: randomUUID(), period_id: data![0].id, user_id: james.id }).throwOnError();
  await manage(page, organizer, id);
  await expect(page.getByText("ช่วงนี้เริ่มแล้ว แก้ไขไม่ได้")).toBeVisible();
  await expect(names(page)).toHaveCount(2);
  await expect(names(page).getByRole("button")).toHaveCount(0);
  await expect(page.getByRole("checkbox")).toHaveCount(1); // only the later one
  await expect(page.getByRole("checkbox")).not.toBeChecked();
  // He can still come back, in the later period
  await button(page, "เพิ่มเจมส์กลับ").click();
  await expect(dialog(page).locator("li")).toHaveText(["23:58–24:00 น. ว่าง 8 ที่"]);
  await dialog(page).getByRole("button", { name: "เพิ่มกลับ" }).click();
  await expect(tab(page, "23:58–24:00")).toHaveText("23:58–24:003/10 คน");
  await expect(names(page)).toHaveCount(2); // the first one, still open here, is as it was
  await expect(button(page, "เพิ่มเจมส์กลับ")).toHaveCount(0); // nowhere left to add him
  await tab(page, "23:58–24:00").click();
  await expect(names(page).getByRole("button")).toHaveCount(2);

  const old = await makeGroup(organizer, { date: addDays(thaiToday(), -1), periods: [{ ...early, people: [mind] }] });
  await page.goto(`/groups/${old.id}/manage`);
  await expect(page.getByText("ก๊วนนี้เริ่มแล้ว แก้ไขไม่ได้")).toBeVisible();
  await expect(page.locator(".group-page").getByRole("button")).toHaveCount(0);
  await expect(page.getByLabel(NAME)).toHaveCount(0);
});

test("AC-GS-018-3 and 015-5: a command sent straight to the server by someone else, or against the organizer, does nothing", async ({ page, browser }) => {
  const [organizer, player] = await members("ต้น", "มายด์");
  const { id } = await makeGroup(organizer, { periods: [{ ...early, people: [player] }] });
  const state = async () => (await db.from("group_periods").select("people:group_people(id, user_id, guest_id), removed:group_removed(id)").eq("group_id", id).single().throwOnError()).data!;
  await manage(page, organizer, id);
  /** What the browser sends for a press */
  const sentBy = async (press: () => Promise<void>) => {
    const [request] = await Promise.all([page.waitForRequest((r) => r.method() === "POST" && "next-action" in r.headers()), press()]);
    return { headers: { "next-action": request.headers()["next-action"], "content-type": request.headers()["content-type"] }, data: request.postData()! };
  };
  const add = await sentBy(() => type(page, "ก้อง"));
  await expect(names(page)).toHaveCount(3);
  await button(page, "นำมายด์ออก").click();
  const remove = await sentBy(() => dialog(page).getByRole("button", { name: "นำมายด์ออก" }).click());
  await expect(removed(page)).toHaveCount(1);
  const back = await sentBy(() => button(page, "เพิ่มมายด์กลับ").click());
  await expect(names(page)).toHaveCount(3);

  const before = await state();
  const placeOf = (who: { id: string }) => before.people.find((p) => p.user_id === who.id)!.id as string;
  const old = JSON.parse(remove.data)[1] as string;
  const other = async (who: typeof player | null) => {
    const context = await browser.newContext({ baseURL: test.info().project.use.baseURL });
    const theirs = await context.newPage();
    if (who) await enter(theirs, who);
    return { context, post: (command: typeof add) => theirs.request.post(`/groups/${id}/manage`, command) };
  };
  const commands = [
    { ...add, data: add.data.replace(JSON.parse(add.data)[1], randomUUID()) },
    { ...remove, data: remove.data.replace(old, placeOf(player)) },
    back,
  ];
  for (const who of [null, player, await member()]) {
    const { context, post } = await other(who);
    for (const command of commands) await post(command);
    await context.close();
  }
  expect(await state()).toEqual(before);

  // The same way of sending works for the organizer, so the test above really asked. But not against themselves.
  const { context, post } = await other(organizer);
  expect(await (await post({ ...remove, data: remove.data.replace(old, placeOf(organizer)) })).text()).toContain("failed");
  expect(await state()).toEqual(before);
  await post(commands[1]);
  expect((await state()).people).toHaveLength(2);
  await context.close();
});

test("a lost connection says so, keeps the name, and trying again adds it once", async ({ page }) => {
  const [organizer] = await members("ต้น");
  const { id } = await makeGroup(organizer);
  await manage(page, organizer, id);
  let lost = true;
  await page.route(`**/groups/${id}/manage`, async (route) => {
    if (route.request().method() !== "POST" || !lost) return route.continue();
    lost = false;
    await route.fetch(); // saved, but the answer never arrives
    await route.abort();
  });
  await type(page, "ก้อง");
  await expect(page.getByText("บันทึกไม่สำเร็จ ลองอีกครั้ง")).toBeVisible();
  await expect(page.getByLabel(NAME)).toHaveValue("ก้อง");
  await addButton(page).click();
  await expect(names(page)).toHaveCount(2);
  await expect(places(page)).toHaveText("2 จาก 10 คน");
});

test("when login has ended, the name is still there after logging in again", async ({ page }) => {
  const [organizer] = await members("ต้น");
  const { id } = await makeGroup(organizer);
  await manage(page, organizer, id);
  await expect(page.getByLabel(NAME)).toBeEnabled();
  await page.context().clearCookies();
  await type(page, "ก้อง");
  await expect(page).toHaveURL(/\/login\?next=/);
  await enter(page, organizer);
  await page.goto(`/groups/${id}/manage`);
  await expect(page.getByLabel(NAME)).toHaveValue("ก้อง");
  await expect(names(page)).toHaveCount(1);
});

test("AC-GS-015-7: someone who left a moment ago cannot be taken out, and the list is new", async ({ page }) => {
  const [organizer, mind] = await members("ต้น", "มายด์");
  const { id } = await makeGroup(organizer, { periods: [{ ...early, people: [mind] }] });
  await manage(page, organizer, id);
  await button(page, "นำมายด์ออก").click();
  await db.rpc("leave_group", { p_user: mind.id, p_group: id }).throwOnError();
  await dialog(page).getByRole("button", { name: "นำมายด์ออก" }).click();
  await expect(page.getByText("รายชื่อเปลี่ยนไปแล้ว ดูรายชื่อล่าสุดก่อน")).toBeVisible();
  await expect(names(page)).toHaveCount(1);
  await expect(removed(page)).toHaveCount(0);
});

test("AC-CS-018: long names, three periods and the questions fit every width", async ({ page }) => {
  const [organizer, other] = await members("ก".repeat(30), "W".repeat(30));
  const periods = [{ starts: "18:00", ends: "19:00" }, early, late].map((p, i) => ({ ...p, capacity: i ? 33 : 3, people: [other] }));
  const { id } = await makeGroup(organizer, { periods });
  await typed(id, "ชื่อยาวมาก".repeat(3), 0);
  await typed(id, "W".repeat(30), 1);
  const { data } = await db.from("group_people").select("id, period:group_periods!inner(group_id)").eq("period.group_id", id).not("guest_id", "is", null).throwOnError();
  for (const place of data!) await db.rpc("remove_person", { p_user: organizer.id, p_group: id, p_place: place.id, p_all: false }).throwOnError();
  await typed(id, "ชื่อยาวมาก".repeat(3), 0);
  await manage(page, organizer, id);
  await expect(removed(page)).toHaveCount(1);
  const fits = async () => {
    for (const width of [360, 768, 1023, 1024, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      expect(await pageWidth(page), `${width}`).toBeLessThanOrEqual(width);
      expect(await tooSmall(page), `${width}`).toEqual([]);
      const cut = await page.locator(":is(.group-page, dialog[open]) *:not(svg *)").evaluateAll((all) =>
        all.filter((e) => e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 0 && getComputedStyle(e).display !== "inline").map((e) => `${e.tagName}.${e.className}`),
      );
      expect(cut, `${width}`).toEqual([]);
    }
  };
  await fits();
  await page.getByRole("button", { name: /^นำ.*ออก$/ }).first().click();
  await fits();
  await dialog(page).getByRole("button", { name: "ไม่นำออก" }).click();
  await page.getByRole("button", { name: /^เพิ่ม.*กลับ$/ }).click();
  await expect(dialog(page)).toBeVisible();
  await fits();
});
