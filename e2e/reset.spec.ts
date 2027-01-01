import { expect, test, type Page } from "@playwright/test";
import {
  BROKEN, db, field, heading, invalid, letMinutePass, logIn, mails, member, otherBrowser, person, resetLinks, signUp,
} from "./people";

const SENT =
  "ถ้าอีเมลนี้มีบัญชีแบบ username เราส่งลิงก์ให้แล้ว ถ้าเคยใช้ LINE, Google หรือ Facebook ให้กลับไป login ด้วยวิธีนั้น";
const WRONG = "username หรือรหัสผ่านไม่ถูกต้อง ลองอีกครั้ง";
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

async function ask(page: Page, email: string) {
  await page.goto("/forgot");
  await field(page, "อีเมล").fill(email);
  await button(page, "ส่งลิงก์").click();
}
/** Asks for a link and waits for the email, which leaves after the answer. */
async function askLink(page: Page, email: string, count = 1) {
  await ask(page, email);
  await expect(page.getByText(SENT)).toBeVisible();
  await expect.poll(async () => (await resetLinks(email)).length).toBe(count);
  return (await resetLinks(email))[0];
}
async function save(page: Page, password: string) {
  await field(page, "รหัสผ่านใหม่").fill(password);
  await button(page, "บันทึกรหัสผ่านใหม่").click();
}
const canLogIn = async (page: Page, username: string, password: string) => {
  await logIn(page, username, password);
  await expect(page).toHaveURL("/");
};

test("from login: ask for a link, set a new password, and log in with it", async ({ page }) => {
  const who = await member();
  await page.goto("/login?next=/account");
  await page.getByRole("link", { name: "ลืมรหัสผ่าน" }).click();
  await expect(heading(page, "ลืมรหัสผ่าน")).toBeVisible();
  await expect(page.getByRole("navigation", { name: "เมนูหลัก" }).getByRole("link", { name: "บัญชี" })).toHaveAttribute("aria-current", "page");
  await field(page, "อีเมล").fill(` ${who.email.toUpperCase()} `);
  await button(page, "ส่งลิงก์").click();
  await expect(page.getByText(SENT)).toBeVisible();
  await expect.poll(async () => (await mails(who.email)).map((m) => m.Subject)).toEqual(["ตั้งรหัสผ่านใหม่ของ BOS"]);
  expect((await mails(who.email))[0].Text).toContain(who.username);

  const [link] = await resetLinks(who.email);
  const { data } = await db.from("reset_links").select("token_hash, expires_at, usernames!inner(email)").eq("usernames.email", who.email).throwOnError();
  expect((Date.parse(data[0].expires_at) - Date.now()) / 60_000).toBeCloseTo(60, -1);
  expect(link).not.toContain(data[0].token_hash);

  // Opening the link, as email scanners do, does not use it up.
  await page.goto(link);
  await page.goto(link);
  await expect(heading(page, "ตั้งรหัสผ่านใหม่")).toBeVisible();
  await save(page, "a-new-password");
  await expect(page.getByText("ตั้งรหัสผ่านใหม่แล้ว เข้าสู่ระบบด้วยรหัสใหม่ได้เลย")).toBeVisible();
  await expect(page).toHaveURL("/login?reset=1&next=%2Faccount");

  for (const [password, url] of [[who.password, /\/login/], ["a-new-password", "/account"]] as const) {
    await field(page, "Username").fill(who.username);
    await field(page, "รหัสผ่าน").fill(password);
    await button(page, "เข้าสู่ระบบ").click();
    if (password === who.password) await expect(page.getByText(WRONG)).toBeVisible();
    await expect(page).toHaveURL(url);
  }
});

test("every address gets the same answer, but only a confirmed account gets a link", async ({ page }) => {
  const known = await member();
  const unknown = person();
  const waiting = person();
  await signUp(page, waiting);
  const looks: string[] = [];
  for (const { email } of [known, unknown, waiting]) {
    await ask(page, email);
    await expect(page.getByText(SENT)).toBeVisible();
    await expect(field(page, "อีเมล")).toHaveValue(email);
    looks.push(await page.locator("main").innerText());
  }
  expect(new Set(looks).size).toBe(1);
  await expect.poll(async () => (await resetLinks(known.email)).length).toBe(1);
  await page.waitForTimeout(1500); // enough for an email that should not come
  expect(await mails(unknown.email)).toEqual([]);
  expect((await mails(waiting.email)).map((m) => m.Subject)).toEqual(["ยืนยันอีเมลของคุณกับ BOS"]);
});

test("an empty or wrong email asks for nothing", async ({ page }) => {
  await page.goto("/forgot");
  await button(page, "ส่งลิงก์").click();
  await invalid(page, "อีเมล", "ใส่อีเมล");
  await expect(field(page, "อีเมล")).toBeFocused();
  await field(page, "อีเมล").fill("   ");
  await button(page, "ส่งลิงก์").click();
  await invalid(page, "อีเมล", "ใส่อีเมล");
  for (const wrong of ["mind", "mind@", "mind@example", "a b@example.com"]) {
    await field(page, "อีเมล").fill(wrong);
    await button(page, "ส่งลิงก์").click();
    await invalid(page, "อีเมล", "รูปแบบอีเมลไม่ถูกต้อง");
    await expect(page.getByText(SENT)).toHaveCount(0);
  }
});

test("a used, old or made-up link changes nothing and offers a new one", async ({ page }) => {
  const who = await member();
  const first = await askLink(page, who.email);
  await page.goto(first);
  const late = await page.context().newPage();
  await late.goto(first);
  await save(page, "12345678");
  await expect(heading(page, "เข้าสู่ระบบ")).toBeVisible();

  // Used while it was still open in another tab, and opened again later.
  await save(late, "another-password");
  await expect(heading(late, "ลิงก์นี้ใช้ไม่ได้แล้ว")).toBeVisible();
  await late.close();
  await page.goto(first);
  await expect(heading(page, "ลิงก์นี้ใช้ไม่ได้แล้ว")).toBeVisible();
  await letMinutePass(`reset:${who.email}`);
  await button(page, "ส่งลิงก์ใหม่").click();
  await expect(page.getByText(SENT)).toBeVisible();
  await expect.poll(async () => (await resetLinks(who.email)).length).toBe(2);

  // One hour later
  const [second] = await resetLinks(who.email);
  expect(second).not.toBe(first);
  await page.goto(second);
  await expect(heading(page, "ตั้งรหัสผ่านใหม่")).toBeVisible();
  const { data: row } = await db.from("usernames").select("id").eq("username", who.username).single().throwOnError();
  await db.from("reset_links").update({ expires_at: new Date(Date.now() - 1000).toISOString() }).eq("username_id", row.id).throwOnError();
  await save(page, "another-password");
  await expect(heading(page, "ลิงก์นี้ใช้ไม่ได้แล้ว")).toBeVisible();
  await page.goto(second);
  await expect(heading(page, "ลิงก์นี้ใช้ไม่ได้แล้ว")).toBeVisible();

  for (const query of ["", "?token=wrong", "?token=a&token=b", "?token=%00"]) {
    await page.goto(`/forgot/link${query}`);
    await expect(heading(page, "ลิงก์นี้ใช้ไม่ได้แล้ว")).toBeVisible();
  }
  await button(page, "ส่งลิงก์ใหม่").click();
  await expect(heading(page, "ลืมรหัสผ่าน")).toBeVisible(); // nobody knows whose link it was
  await canLogIn(page, who.username, "12345678");
});

test("a short, empty or too long password is not saved, and the link still works", async ({ page }) => {
  const who = await member();
  await page.goto(await askLink(page, who.email));
  for (const [password, message] of [
    ["", "ใส่รหัสผ่าน"], ["1234567", "รหัสผ่านต้องมีอย่างน้อย 8 ตัว"], ["a".repeat(73), "รหัสผ่านยาวเกินไป ลองใช้รหัสที่สั้นลง"],
  ]) {
    await save(page, password);
    await invalid(page, "รหัสผ่านใหม่", message);
    await expect(field(page, "รหัสผ่านใหม่")).toHaveValue(password);
  }
  await button(page, "แสดงรหัสผ่าน").click();
  await expect(field(page, "รหัสผ่านใหม่")).toHaveAttribute("type", "text");
  await save(page, "12345678");
  await expect(heading(page, "เข้าสู่ระบบ")).toBeVisible();
  await canLogIn(page, who.username, "12345678");
});

test("the link works on another device, logs out everywhere, and ends the other links", async ({ page, browser }) => {
  const who = await member();
  await canLogIn(page, who.username, who.password);
  const first = await askLink(page, who.email);
  await letMinutePass(`reset:${who.email}`);
  const second = await askLink(page, who.email, 2);
  const phone = await otherBrowser(browser);
  await phone.goto(second);
  await save(phone, "a-new-password");
  await expect(heading(phone, "เข้าสู่ระบบ")).toBeVisible();

  await page.goto("/account");
  await expect(heading(page, "เข้าสู่ระบบ")).toBeVisible();
  await page.goto(first);
  await expect(heading(page, "ลิงก์นี้ใช้ไม่ได้แล้ว")).toBeVisible();
  await canLogIn(page, who.username, "a-new-password");
  await phone.context().close();
});

test("one email a minute and ten a day, counted apart from sign up", async ({ page }) => {
  const who = await member();
  await db.from("email_sends").insert({ email: who.email, sent_count: 10 }).throwOnError(); // sign up emails
  await askLink(page, who.email);
  await ask(page, who.email);
  await expect(page.getByText(SENT)).toBeVisible();
  await letMinutePass(`reset:${who.email}`);
  await askLink(page, who.email, 2);
  await db.from("email_sends").upsert({ email: `reset:${who.email}`, sent_count: 10 }).throwOnError();
  await ask(page, who.email);
  await expect(page.getByText(SENT)).toBeVisible();
  await page.waitForTimeout(1500); // enough for an email that should not come
  expect(await resetLinks(who.email)).toHaveLength(2);
});

test("when email does not work, every address sees the same error and may try again at once", async ({ page }) => {
  const who = await member();
  for (const email of [who.email, person().email]) {
    await page.goto(`${BROKEN}/forgot`);
    await field(page, "อีเมล").fill(email);
    await button(page, "ส่งลิงก์").click();
    await expect(page.getByText("ส่งลิงก์ไม่สำเร็จ ลองอีกครั้ง")).toBeVisible();
    await expect(page.getByText(SENT)).toHaveCount(0);
  }
  await askLink(page, who.email);
});

test("losing the connection keeps the new password and the link", async ({ page, context }) => {
  const who = await member();
  await page.goto(await askLink(page, who.email));
  await context.setOffline(true);
  await save(page, "a-new-password");
  await expect(page.getByText("บันทึกรหัสผ่านไม่สำเร็จ ลองอีกครั้ง")).toBeVisible();
  await context.setOffline(false);
  await expect(field(page, "รหัสผ่านใหม่")).toHaveValue("a-new-password");
  await button(page, "บันทึกรหัสผ่านใหม่").click();
  await expect(heading(page, "เข้าสู่ระบบ")).toBeVisible();
});

test("every size fits, and everything is big enough to press", async ({ page }) => {
  const who = await member();
  const link = await askLink(page, who.email);
  for (const width of [360, 768, 1023, 1024, 1280]) {
    await page.setViewportSize({ width, height: 740 });
    for (const path of ["/login", "/forgot", link, "/forgot/link?token=x"]) {
      await page.goto(path);
      const at = `${path} at ${width}`;
      await expect(page.getByRole("heading", { level: 1 }), at).toBeVisible();
      if (path === "/forgot") {
        await field(page, "อีเมล").fill(`${"long".repeat(12)}@example.com`);
        await button(page, "ส่งลิงก์").click();
        await expect(page.getByText(SENT)).toBeInViewport({ ratio: 1 });
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth), at).toBeLessThanOrEqual(width);
      const small = await page.locator("a:visible, button:visible, input:visible").evaluateAll((all) =>
        all.filter((e) => e.getBoundingClientRect().height < 44 || e.getBoundingClientRect().width < 44).map((e) => e.textContent));
      expect(small, `${at}: too small to press`).toEqual([]);
    }
  }
});

test("visitors cannot reach the links, and no password ends up in the address", async ({ request, page }) => {
  const headers = { apikey: process.env.SUPABASE_PUBLISHABLE_KEY! };
  expect((await request.get(`${process.env.SUPABASE_URL}/rest/v1/reset_links`, { headers })).ok()).toBe(false);

  // What the browser has before our script is ready: a form that cannot put the password in the address.
  const html = await (await request.get(await askLink(page, (await member()).email))).text();
  expect(html).toMatch(/<form[^>]* method="post"/);
  expect(html).toMatch(/<button[^>]* disabled=""[^>]*>บันทึกรหัสผ่านใหม่/);
});
