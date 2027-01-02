// Every form and button that calls a server action, on a page from before an update of the site.
import { expect, test, type Page } from "@playwright/test";
import { addDays, thaiToday } from "../lib/thai-date";
import { enter, makeGroup, members, tomorrow } from "./group-data";
import { loadAgain, message, neverStored, update } from "./old-page";
import { accounts, db, field, heading, letMinutePass, links, mails, member, person, signUp, submit } from "./people";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

test("sign up: keeps everything except the password", async ({ page }) => {
  const who = person();
  await page.goto("/signup");
  await field(page, "Username").fill(who.username);
  await field(page, "ชื่อที่แสดง").fill(who.name);
  await field(page, "อีเมล").fill(who.email);
  await field(page, "รหัสผ่าน").fill(who.password);
  const sent = await update(page);
  await submit(page);
  const calls = await loadAgain(page, sent, who.password);
  await expect(field(page, "Username")).toHaveValue(who.username);
  await expect(field(page, "ชื่อที่แสดง")).toHaveValue(who.name);
  await expect(field(page, "อีเมล")).toHaveValue(who.email);
  await expect(field(page, "รหัสผ่าน")).toHaveValue("");
  expect(calls).toEqual([]);
  expect(await accounts(who)).toEqual([]);
  await field(page, "รหัสผ่าน").fill(who.password);
  await submit(page);
  await expect(heading(page, "ไปกดลิงก์ในอีเมล")).toBeVisible();
  expect(await mails(who.email)).toHaveLength(1);
});

test("login: keeps the username, and never the password, also when it is shown", async ({ page }) => {
  const who = await member();
  await page.goto("/login?next=/my-groups");
  await field(page, "Username").fill(who.username);
  await field(page, "รหัสผ่าน").fill(who.password);
  await button(page, "แสดงรหัสผ่าน").click();
  await expect(field(page, "รหัสผ่าน")).toHaveAttribute("type", "text");
  const sent = await update(page);
  await button(page, "เข้าสู่ระบบ").click();
  await expect(message(page)).toBeVisible();
  await neverStored(page, who.password);
  await loadAgain(page, sent, who.password);
  await expect(field(page, "Username")).toHaveValue(who.username);
  await expect(field(page, "รหัสผ่าน")).toHaveValue("");

  // Given back once only
  await page.reload();
  await expect(button(page, "เข้าสู่ระบบ")).toBeEnabled();
  await expect(field(page, "Username")).toHaveValue("");
  await field(page, "Username").fill(who.username);
  await field(page, "รหัสผ่าน").fill(who.password);
  await button(page, "เข้าสู่ระบบ").click();
  await expect(page).toHaveURL("/my-groups");
});

test("forgot the password: keeps the email, also with the browser's own reload and after a change", async ({ page }) => {
  await page.goto("/forgot");
  await field(page, "อีเมล").fill("first@example.com");
  await update(page);
  await button(page, "ส่งลิงก์").click();
  await expect(message(page)).toBeVisible();
  await field(page, "อีเมล").fill("second@example.com");
  await page.reload();
  await expect(field(page, "อีเมล")).toHaveValue("second@example.com");
});

test("a new password: says so, keeps nothing, and the link still works", async ({ page }) => {
  const who = await member();
  const token = "A".repeat(20) + who.username;
  const [row] = await accounts(who);
  const { createHash } = await import("node:crypto");
  await db.from("reset_links").insert({ token_hash: createHash("sha256").update(token).digest("hex"), username_id: row.id }).throwOnError();
  await page.goto(`/forgot/link?token=${token}`);
  await field(page, "รหัสผ่านใหม่").fill("brand-new-password");
  await button(page, "แสดงรหัสผ่าน").click();
  const sent = await update(page);
  await button(page, "บันทึกรหัสผ่านใหม่").click();
  await loadAgain(page, sent, "brand-new-password");
  await expect(field(page, "รหัสผ่านใหม่")).toHaveValue("");

  await page.goto("/forgot/link?token=wrong");
  const again = await update(page);
  await button(page, "ส่งลิงก์ใหม่").click();
  await loadAgain(page, again);
  await expect(button(page, "ส่งลิงก์ใหม่")).toBeVisible();
});

test("the emails of a sign up: sending again, confirming, and a new link", async ({ page }) => {
  const who = person();
  await signUp(page, who);
  await letMinutePass(who.email);
  await page.reload();
  const sent = await update(page);
  await button(page, "ส่งอีเมลอีกครั้ง").click();
  await loadAgain(page, sent);
  await expect(button(page, "ส่งอีเมลอีกครั้ง")).toBeVisible();
  expect(await mails(who.email)).toHaveLength(1);

  // Opened a moment before the update, so confirming itself meets the new version
  const [link] = await links(who.email);
  const confirming = await update(page);
  await page.goto(link);
  await loadAgain(page, confirming);
  await expect(heading(page, "ยืนยันอีเมลแล้ว")).toBeVisible();

  await page.goto("/verify/link?token=wrong");
  await expect(heading(page, "ลิงก์นี้ใช้ไม่ได้แล้ว")).toBeVisible();
  const asking = await update(page);
  await button(page, "ส่งลิงก์ใหม่").click();
  await expect(message(page)).toBeVisible();
  expect(asking).toHaveLength(1);
});

test("the name in the account: keeps what was typed, for its owner", async ({ page }) => {
  const [who] = await members("ชื่อเดิม");
  await enter(page, who);
  await page.goto("/account/name");
  await field(page, "ชื่อที่แสดง").fill("ชื่อใหม่");
  const sent = await update(page);
  await button(page, "บันทึก").click();
  await loadAgain(page, sent);
  await expect(field(page, "ชื่อที่แสดง")).toHaveValue("ชื่อใหม่");
});

test("a new group: keeps the whole form, and makes one group", async ({ page }) => {
  const [who] = await members("คนจัด");
  await enter(page, who);
  await page.goto("/groups/new");
  const day = addDays(thaiToday(), 3);
  await field(page, "ชื่อก๊วน").fill(`ก๊วน ${who.username}`);
  await field(page, "สนาม").selectOption({ index: 1 });
  await field(page, "วันที่").selectOption(day);
  await field(page, "จำนวนคอร์ท").fill("2");
  await field(page, "รับได้กี่คน").fill("12");
  const sent = await update(page);
  await button(page, "สร้างก๊วน").click();
  await loadAgain(page, sent);
  await expect(field(page, "ชื่อก๊วน")).toHaveValue(`ก๊วน ${who.username}`);
  await expect(field(page, "วันที่")).toHaveValue(day);
  await expect(field(page, "รับได้กี่คน")).toHaveValue("12");
  const groups = () => db.from("groups").select("id").eq("organizer_id", who.id).throwOnError().then(({ data }) => data!.length);
  expect(await groups()).toBe(0);
  await button(page, "สร้างก๊วน").click();
  await expect(page).toHaveURL(/\/manage/);
  expect(await groups()).toBe(1);
});

test("changing a group: keeps the whole form, and still never writes over a newer change", async ({ page }) => {
  const [organizer, admin] = await members("คนจัด", "ผู้ดูแล");
  await db.from("profiles").update({ is_admin: true }).eq("id", admin.id).throwOnError();
  // An Admin changes groups with the same form
  for (const who of [organizer, admin]) {
    const { id, name } = await makeGroup(organizer, {
      periods: [{ starts: "17:00", ends: "18:00" }, { starts: "18:00", ends: "19:00" }, { starts: "19:00", ends: "20:00" }],
    });
    const period = (n: number) => page.getByRole("group", { name: `ช่วงที่ ${n}` });
    const saved = async () => (await db.from("groups").select("name").eq("id", id).single().throwOnError()).data.name;
    await page.context().clearCookies();
    await enter(page, who);
    await page.goto(`/groups/${id}/edit`);
    await field(page, "ชื่อก๊วน").fill("ชื่อใหม่");
    await button(page, "ลบช่วงนี้ ช่วงที่ 2").click();
    await period(2).getByLabel("รับได้กี่คน").fill("7");
    await period(2).getByLabel("เวลาจบ").selectOption("21:00");
    const sent = await update(page);
    await button(page, "บันทึก").click();
    await expect(message(page)).toBeVisible();
    await field(page, "ช่องทางติดต่อ").fill("LINE: new"); // changed after the message
    const calls = await loadAgain(page, sent);
    const asTyped = async () => {
      await expect(field(page, "ชื่อก๊วน")).toHaveValue("ชื่อใหม่");
      await expect(field(page, "ช่องทางติดต่อ")).toHaveValue("LINE: new");
      await expect(period(1).getByLabel("เวลาเริ่ม")).toHaveValue("17:00");
      await expect(period(1).getByLabel("เวลาจบ")).toHaveValue("18:00");
      await expect(period(2).getByLabel("เวลาเริ่ม")).toHaveValue("19:00");
      await expect(period(2).getByLabel("เวลาจบ")).toHaveValue("21:00");
      await expect(period(2).getByLabel("รับได้กี่คน")).toHaveValue("7");
      await expect(period(3)).toHaveCount(0);
    };
    await asTyped();
    expect(calls).toEqual([]);
    expect(await saved()).toBe(name);

    if (who === organizer) {
      await button(page, "บันทึก").click();
      await expect(page).toHaveURL(/saved=1$/);
      expect(await saved()).toBe("ชื่อใหม่");
      continue;
    }
    // Someone else saves between the two versions of this page: loading again must not hide that
    const again = await update(page);
    await button(page, "บันทึก").click();
    await expect(message(page)).toBeVisible();
    await db.from("groups").update({ name: "ของคนอื่น", edited_at: new Date().toISOString() }).eq("id", id).throwOnError();
    await loadAgain(page, again);
    await asTyped();
    await button(page, "บันทึก").click();
    await expect(page.getByText(/ก๊วนนี้ถูกแก้ไปแล้ว/)).toBeVisible();
    expect(await saved()).toBe("ของคนอื่น");
  }
});

test("cancelling a group: says so, and cancels nothing until it is pressed again", async ({ page }) => {
  const [organizer] = await members("คนจัด");
  const { id } = await makeGroup(organizer);
  await enter(page, organizer);
  await page.goto(`/groups/${id}/manage`);
  const cancel = async () => {
    await page.locator(".group-tools > *").and(button(page, "ยกเลิกก๊วน")).click();
    await page.getByRole("dialog").getByRole("button", { name: "ยกเลิกก๊วน", exact: true }).click();
  };
  const sent = await update(page);
  await cancel();
  expect(await loadAgain(page, sent)).toEqual([]);
  const cancelled = async () => (await db.from("groups").select("cancelled_at").eq("id", id).single().throwOnError()).data.cancelled_at;
  expect(await cancelled()).toBeNull();
  await cancel();
  await expect(page.getByText("ยกเลิกก๊วนแล้ว อย่าลืมบอกคนในก๊วน")).toBeVisible();
  expect(await cancelled()).not.toBeNull();
});

test("hiding a group and showing it again: says so, and changes nothing until it is pressed again", async ({ page }) => {
  const [organizer, admin] = await members("คนจัด", "ผู้ดูแล");
  await db.from("profiles").update({ is_admin: true }).eq("id", admin.id).throwOnError();
  const { id } = await makeGroup(organizer);
  const hidden = async () => (await db.from("groups").select("is_hidden").eq("id", id).single().throwOnError()).data.is_hidden;
  const hide = async () => {
    await button(page, "ซ่อนก๊วน").click();
    await page.getByRole("dialog").getByRole("button", { name: "ซ่อนก๊วน", exact: true }).click();
  };
  await enter(page, admin);
  await page.goto(`/groups/${id}/manage`);
  const hiding = await update(page);
  await hide();
  expect(await loadAgain(page, hiding)).toEqual([]);
  expect(await hidden()).toBe(false);
  await hide();
  await expect(page.getByText("ซ่อนอยู่", { exact: true })).toBeVisible();
  expect(await hidden()).toBe(true);

  const showing = await update(page);
  await button(page, "แสดงอีกครั้ง").click();
  expect(await loadAgain(page, showing)).toEqual([]);
  expect(await hidden()).toBe(true);
  await button(page, "แสดงอีกครั้ง").click();
  await expect(page.getByText("แสดงก๊วนแล้ว")).toBeVisible();
  expect(await hidden()).toBe(false);
});

test("joining: keeps the chosen periods, does not join by itself, and leaving says so too", async ({ page }) => {
  const [organizer, who] = await members("คนจัด", "คนเล่น");
  const { id } = await makeGroup(organizer, {
    date: tomorrow(), periods: [{ starts: "17:00", ends: "18:00" }, { starts: "19:00", ends: "20:00" }, { starts: "20:00", ends: "21:00" }],
  });
  await enter(page, who);
  await page.goto(`/groups/${id}`);
  const box = (n: number) => page.getByRole("checkbox").nth(n);
  await box(1).check();
  const sent = await update(page);
  await page.getByRole("button", { name: /^เข้าร่วม/ }).click();
  await expect(message(page)).toBeVisible();
  await box(2).check(); // changed after the message
  await loadAgain(page, sent);
  await expect(box(1)).toBeChecked();
  await expect(box(2)).toBeChecked();
  await expect(box(0)).not.toBeChecked();
  await expect(page).toHaveURL(`/groups/${id}`);
  const places = () => db.from("group_people").select("id").eq("user_id", who.id).throwOnError().then(({ data }) => data!.length);
  expect(await places()).toBe(0);
  await page.getByRole("button", { name: /^เข้าร่วม/ }).click();
  await expect(page.getByText("คุณอยู่ในก๊วนนี้แล้ว 2 ช่วง")).toBeVisible();

  const leaving = await update(page);
  await button(page, "ออกจากช่วงนี้ 19:00–20:00 น.").click();
  await page.getByRole("dialog").getByRole("button", { name: "ออกจากช่วงนี้" }).click();
  await loadAgain(page, leaving);
  expect(await places()).toBe(2);
});

test("the people of a group: keeps the typed name and its periods, also when another button meets the update", async ({ page }) => {
  const [organizer, player] = await members("คนจัด", "คนเล่น");
  const { id } = await makeGroup(organizer, {
    periods: [{ starts: "17:00", ends: "18:00", people: [player] }, { starts: "19:00", ends: "20:00" }],
  });
  await enter(page, organizer);
  const name = field(page, "ชื่อที่ใช้เรียก");
  const box = (n: number) => page.locator(".add-person").getByRole("checkbox").nth(n);
  await page.goto(`/groups/${id}/manage`);
  await name.fill("พี่เอ");
  await box(1).check();
  await box(0).uncheck();
  const sent = await update(page);
  await page.locator(".add-person").getByRole("button", { name: /^เพิ่ม/ }).click();
  await loadAgain(page, sent);
  await expect(name).toHaveValue("พี่เอ");
  await expect(box(0)).not.toBeChecked();
  await expect(box(1)).toBeChecked();

  const removing = await update(page);
  await button(page, "นำคนเล่นออก").click();
  await page.getByRole("dialog").getByRole("button", { name: "นำคนเล่นออก" }).click();
  await loadAgain(page, removing);
  await expect(name).toHaveValue("พี่เอ");
  await expect(button(page, "นำคนเล่นออก")).toBeVisible();
});

test("what a guest typed is not given back after a minute", async ({ page }) => {
  await page.clock.install();
  await page.goto("/forgot");
  await field(page, "อีเมล").fill("someone@example.com");
  await update(page);
  await button(page, "ส่งลิงก์").click();
  await expect(message(page)).toBeVisible();
  await page.goto("/courts");
  await page.clock.fastForward(61_000);
  await page.goto("/forgot");
  await expect(button(page, "ส่งลิงก์")).toBeEnabled();
  await expect(field(page, "อีเมล")).toHaveValue("");
});
