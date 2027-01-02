import { expect, test, type Page } from "@playwright/test";
import { test as faultyTest } from "./faulty-app";
import { HOME_TITLE, isComputer, menu } from "./helpers";
import { db, field, heading, logIn, member } from "./people";

const GUEST = ["สนาม", "ก๊วน", "ก๊วนของฉัน", "เข้าสู่ระบบ"];
const MEMBER = ["สนาม", "ก๊วน", "ก๊วนของฉัน", "บัญชี"];
const links = (page: Page) => page.locator("#home-menu a");
const press = async (page: Page, name: string) => {
  if (!isComputer(page)) await page.getByRole("button", { name: "เปิดเมนู" }).click();
  await menu(page).getByRole("link", { name, exact: true }).click();
};

test("the home menu says log in to a guest, and account to a member, also after going back", async ({ page }) => {
  const who = await member();
  await page.goto("/");
  await expect(links(page)).toHaveText(GUEST);
  await press(page, "เข้าสู่ระบบ");
  await expect(page).toHaveURL("/login?for=account&next=%2Faccount");
  await field(page, "Username").fill(who.username);
  await field(page, "รหัสผ่าน").fill(who.password);
  await page.getByRole("button", { name: "เข้าสู่ระบบ" }).click();
  await expect(heading(page, "บัญชีของฉัน")).toBeVisible();

  await page.goBack();
  await expect(page).toHaveURL("/");
  await expect(links(page)).toHaveText(MEMBER);
  await press(page, "บัญชี");
  await expect(heading(page, "บัญชีของฉัน")).toBeVisible();

  await page.getByRole("button", { name: "ออกจากระบบ" }).click();
  await expect(page).toHaveURL("/");
  await expect(links(page)).toHaveText(GUEST);
  await page.goBack();
  await expect(page).toHaveURL("/");
  await expect(links(page)).toHaveText(GUEST);
});

test("the right word is in the page before its script runs, and other pages keep the word account", async ({ page, browser, baseURL }) => {
  const plain = await browser.newContext({ javaScriptEnabled: false });
  const other = await plain.newPage();
  await other.goto(baseURL!);
  await expect(links(other)).toHaveText(GUEST);
  await plain.close();
  for (const path of ["/courts", "/groups", "/login"]) {
    await page.goto(path);
    await expect(menu(page).getByRole("link", { name: "บัญชี", exact: true })).toBeVisible();
    await expect(menu(page).getByRole("link", { name: "เข้าสู่ระบบ" })).toHaveCount(0);
  }
});

test("a login that has ended on the server counts as a guest", async ({ page }) => {
  const who = await member();
  await logIn(page, who.username, who.password);
  await expect(page).not.toHaveURL(/login/);
  await page.goto("/");
  await expect(links(page)).toHaveText(MEMBER);
  await db.from("sessions").delete().eq("user_id", who.id).throwOnError();
  await page.reload();
  await expect(links(page)).toHaveText(GUEST);
});

faultyTest("the home page does not wait for the database to know who it is, and works when it fails", async ({ page, app, context }) => {
  await context.addCookies([{ name: "bos_session", value: "made-up", url: app.url }]);
  app.database.delay = 4000;
  const start = Date.now();
  await page.goto("/", { waitUntil: "commit" });
  await expect(heading(page, HOME_TITLE)).toBeVisible();
  await expect(links(page)).toHaveText(MEMBER);
  expect(Date.now() - start).toBeLessThan(3500);

  app.database.delay = 0;
  app.database.fails = true;
  await page.goto("/");
  await expect(heading(page, HOME_TITLE)).toBeVisible();
  await expect(links(page)).toHaveText(MEMBER);
});
