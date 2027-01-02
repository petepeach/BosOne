// Too many wrong passwords for one username: wait 15 minutes.
import { expect, test, type Page } from "@playwright/test";
import { db, field, logIn, member, person, resetLinks } from "./people";

const WRONG = "username หรือรหัสผ่านไม่ถูกต้อง ลองอีกครั้ง";
const WAIT = "ลองผิดหลายครั้งเกินไป รอ 15 นาทีแล้วลองใหม่";
const take = async (username: string) =>
  (await db.rpc("take_login_try", { p_username: username, p_tries: 10, p_minutes: 15 }).throwOnError()).data as boolean;
const press = async (page: Page, password: string) => {
  await field(page, "รหัสผ่าน").fill(password);
  await page.getByRole("button", { name: "เข้าสู่ระบบ", exact: true }).click();
};
const note = (page: Page) => page.locator(".note");

test("AC-LG-004-5: after the tenth wrong password even the right one has to wait, the same for a name nobody has", async ({ page }) => {
  const who = await member();
  for (const { username, password } of [who, person()]) {
    for (let n = 0; n < 8; n++) expect(await take(username)).toBe(true);
    await logIn(page, username, "wrong-password"); // the ninth
    await expect(note(page)).toHaveText(WRONG);
    await page.reload();
    await field(page, "Username").fill(username.toUpperCase());
    await press(page, "wrong-password"); // the tenth
    await expect(note(page)).toHaveText(WRONG);
    await press(page, password);
    await expect(note(page)).toHaveText(WAIT);
    await expect(note(page)).toBeInViewport({ ratio: 1 });
    await expect(field(page, "Username")).toHaveValue(username.toUpperCase());
  }
});

test("AC-LG-004-5: a right password starts the count again", async ({ page }) => {
  const who = await member();
  for (let n = 0; n < 9; n++) await take(who.username);
  await logIn(page, who.username, who.password);
  await expect(page).toHaveURL("/");
  for (let n = 0; n < 10; n++) expect(await take(who.username)).toBe(true);
  expect(await take(who.username)).toBe(false);
});

test("AC-LG-004-8: a new password does not end the wait, and works after it", async ({ page }) => {
  const who = await member();
  for (let n = 0; n < 10; n++) await take(who.username);
  await page.goto("/forgot");
  await field(page, "อีเมล").fill(who.email);
  await page.getByRole("button", { name: "ส่งลิงก์", exact: true }).click();
  await expect.poll(async () => (await resetLinks(who.email)).length).toBe(1);
  await page.goto((await resetLinks(who.email))[0]);
  await field(page, "รหัสผ่านใหม่").fill("a-new-password");
  await page.getByRole("button", { name: "บันทึกรหัสผ่านใหม่", exact: true }).click();
  await expect(page).toHaveURL("/login?reset=1");
  await field(page, "Username").fill(who.username);
  await press(page, "a-new-password");
  await expect(note(page).filter({ hasText: WAIT })).toBeVisible();
  await expect(page).toHaveURL(/\/login/);

  // As if the 15 minutes are over, for this username only: other tests count at the same moment. The clock itself is
  // tested in supabase/tests/login_tries.sql.
  await db.rpc("forget_login_tries", { p_username: who.username }).throwOnError();
  await press(page, "a-new-password");
  await expect(page).toHaveURL("/");
});

test("AC-LG-004-5: of many sent at the same moment, only ten are looked at", async ({}, info) => {
  test.skip(info.project.name !== "chrome-computer", "no browser in here, so once is enough");
  for (let round = 0; round < 5; round++) {
    const { username } = person();
    const answers = await Promise.all(Array.from({ length: 30 }, () => take(username)));
    expect(answers.filter(Boolean)).toHaveLength(10);
  }
});

test("visitors cannot reset the count themselves", async ({ request }, info) => {
  test.skip(info.project.name !== "chrome-computer", "no browser in here, so once is enough");
  const headers = { apikey: process.env.SUPABASE_PUBLISHABLE_KEY! };
  const url = `${process.env.SUPABASE_URL}/rest/v1`;
  expect((await request.get(`${url}/login_tries`, { headers })).ok()).toBe(false);
  for (const name of ["forget_login_tries", "return_login_try"]) {
    expect((await request.post(`${url}/rpc/${name}`, { headers, data: { p_username: "x" } })).ok()).toBe(false);
  }
});
