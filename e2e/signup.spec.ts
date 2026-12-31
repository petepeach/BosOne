import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { expect, test, type Browser, type Page } from "@playwright/test";

const PORT = Number(process.env.PORT ?? 3177);
const BROKEN = `http://localhost:${PORT + 1}`; // sign up closed, email not working
const db = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });

const heading = (page: Page, name: string) => page.getByRole("heading", { level: 1, name });
const field = (page: Page, label: string) => page.getByLabel(label, { exact: true });
const invalid = (page: Page, label: string, message: string) =>
  expect(field(page, label)).toHaveAccessibleDescription(new RegExp(message.replace(/[()]/g, "\\$&")));

function person() {
  const id = randomUUID().replaceAll("-", "").slice(0, 14);
  return { username: `t_${id}`, name: "มายด์ ทดสอบ", email: `t${id}@example.com`, password: "a-password" };
}
type Person = ReturnType<typeof person>;

async function fill(page: Page, who: Person) {
  await field(page, "Username").fill(who.username);
  await field(page, "ชื่อที่แสดง").fill(who.name);
  await field(page, "อีเมล").fill(who.email);
  await field(page, "รหัสผ่าน").fill(who.password);
}
const submit = (page: Page) => page.getByRole("button", { name: "สมัคร", exact: true }).click();

async function signUp(page: Page, who: Person) {
  await page.goto("/signup");
  await fill(page, who);
  await submit(page);
  await expect(heading(page, "ไปกดลิงก์ในอีเมล")).toBeVisible();
}
async function logIn(page: Page, username: string, password: string) {
  await page.goto("/login");
  await field(page, "Username").fill(username);
  await field(page, "รหัสผ่าน").fill(password);
  await page.getByRole("button", { name: "เข้าสู่ระบบ" }).click();
}

type Mail = { Subject: string; Text: string };
/** All emails sent to an address, newest first. */
async function mails(address: string): Promise<Mail[]> {
  const box = process.env.MAILBOX_URL!;
  const found = await (await fetch(`${box}/api/v1/search?query=${encodeURIComponent(`to:${address}`)}`)).json();
  return Promise.all(found.messages.map(async (m: { ID: string }) => (await fetch(`${box}/api/v1/message/${m.ID}`)).json()));
}
async function links(address: string) {
  return (await mails(address)).flatMap((m) => m.Text.match(/http\S+\/verify\/link\?token=\S+/g) ?? []);
}
const accounts = async (who: { username: string }) =>
  (await db.from("usernames").select("id, user_id, email").eq("username", who.username)).data!;
/** Pretends the last email to this address was sent long ago. */
const letMinutePass = (email: string) =>
  db.from("email_sends").update({ sent_at: "2020-01-01T00:00:00Z" }).eq("email", email).throwOnError();
const otherBrowser = async (browser: Browser) => (await browser.newContext()).newPage();

test("sign up, confirm the email, and go to login", async ({ page }) => {
  const who = person();
  await signUp(page, who);
  await expect(page).toHaveURL("/verify");
  await expect(page.getByText(`t•••@example.com`)).toBeVisible();
  await expect(page.getByText(who.email)).toHaveCount(0);

  const [row] = await accounts(who);
  const user = (await db.auth.admin.getUserById(row.user_id)).data.user!;
  expect(user.email_confirmed_at).toBeFalsy();
  expect(user.app_metadata.username_id).toBe(row.id);

  // Still waiting: the right password leads back here, a wrong one does not.
  await logIn(page, who.username, "wrong-password");
  await expect(page.getByText("username หรือรหัสผ่านไม่ถูกต้อง ลองอีกครั้ง")).toBeVisible();
  await expect(page).toHaveURL("/login");
  await logIn(page, who.username.toUpperCase(), who.password);
  await expect(page).toHaveURL("/verify");

  const sent = await links(who.email);
  expect(sent).toHaveLength(1);
  await page.goto(sent[0]);
  await expect(heading(page, "ยืนยันอีเมลแล้ว")).toBeVisible();
  expect((await db.auth.admin.getUserById(row.user_id)).data.user!.email_confirmed_at).toBeTruthy();
  await page.getByRole("link", { name: "ไปหน้า login" }).click();
  await expect(heading(page, "เข้าสู่ระบบ")).toBeVisible();

  // The link works once.
  await page.goto(sent[0]);
  await expect(heading(page, "ลิงก์นี้ใช้ไม่ได้แล้ว")).toBeVisible();
  await page.getByRole("button", { name: "ส่งลิงก์ใหม่" }).click();
  await expect(page.getByText("อีเมลนี้ยืนยันแล้ว เข้าสู่ระบบได้เลย")).toBeVisible();

  // Nobody can take the username of a confirmed account, not even this browser.
  await page.goto("/signup");
  await fill(page, { ...person(), username: who.username });
  await submit(page);
  await invalid(page, "Username", "username นี้มีคนใช้แล้ว");
});

test("wrong and empty fields keep the form and create nothing", async ({ page }) => {
  await page.goto("/signup");
  await submit(page);
  await invalid(page, "Username", "ใส่ username");
  await invalid(page, "ชื่อที่แสดง", "ใส่ชื่อที่แสดง");
  await invalid(page, "อีเมล", "ใส่อีเมล");
  await invalid(page, "รหัสผ่าน", "ใส่รหัสผ่าน");
  await expect(field(page, "Username")).toBeFocused();

  const who = { ...person(), email: "mind@", password: "1234567", name: "ก".repeat(31) };
  await fill(page, who);
  await submit(page);
  await invalid(page, "อีเมล", "รูปแบบอีเมลไม่ถูกต้อง");
  await invalid(page, "รหัสผ่าน", "รหัสผ่านต้องมีอย่างน้อย 8 ตัว");
  await invalid(page, "ชื่อที่แสดง", "ชื่อที่แสดงยาวได้ไม่เกิน 30 ตัว");
  await expect(field(page, "Username")).toHaveValue(who.username);
  await expect(field(page, "รหัสผ่าน")).toHaveValue(who.password);
  await field(page, "Username").fill("mind 01");
  await submit(page);
  await expect(page.locator("#username-error")).toHaveText("ใช้ได้เฉพาะ a-z, 0-9 และ _ ยาว 3-20 ตัว");
  expect(await accounts(who)).toEqual([]);
});

test("the limits themselves are allowed: 30 letters in the name and 8 in the password", async ({ page }) => {
  await signUp(page, { ...person(), name: "ก".repeat(30), password: "12345678" });
});

test("another browser cannot take a waiting username, whatever its capitals", async ({ page, browser }) => {
  const who = person();
  await signUp(page, who);
  const other = await otherBrowser(browser);
  await other.goto("/signup");
  const thief = { ...person(), username: who.username.toUpperCase() };
  await fill(other, thief);
  await submit(other);
  await invalid(other, "Username", "username นี้มีคนใช้แล้ว");

  // Knowing the password shows the waiting page there, but still does not allow replacing.
  await logIn(other, who.username, who.password);
  await expect(other).toHaveURL("/verify");
  await other.goto("/signup");
  await fill(other, thief);
  await submit(other);
  await invalid(other, "Username", "username นี้มีคนใช้แล้ว");
  expect((await accounts(who))[0].email).toBe(who.email);
  await other.context().close();
});

test("a wrong email can be fixed from the same browser with the same username", async ({ page }) => {
  const wrong = person();
  const right = { ...wrong, email: person().email };
  await signUp(page, wrong);
  const [first] = await accounts(wrong);
  await page.getByRole("link", { name: "สมัครใหม่" }).click();
  await expect(heading(page, "สมัครด้วย username")).toBeVisible();
  await expect(field(page, "Username")).toHaveValue(wrong.username);
  await expect(field(page, "อีเมล")).toHaveValue(wrong.email);
  await expect(field(page, "รหัสผ่าน")).toHaveValue("");
  await fill(page, right);
  await submit(page);
  await expect(heading(page, "ไปกดลิงก์ในอีเมล")).toBeVisible();

  const rows = await accounts(wrong);
  expect(rows).toHaveLength(1);
  expect(rows[0].email).toBe(right.email);
  expect((await db.auth.admin.getUserById(first.user_id)).data.user).toBeNull();
  await page.goto((await links(wrong.email))[0]);
  await expect(heading(page, "ลิงก์นี้ใช้ไม่ได้แล้ว")).toBeVisible();
  await page.goto((await links(right.email))[0]);
  await expect(heading(page, "ยืนยันอีเมลแล้ว")).toBeVisible();
});

test("an email that already has an account looks normal, and its owner is told", async ({ page, browser }) => {
  const owner = person();
  await signUp(page, owner);
  await page.goto((await links(owner.email))[0]);
  await expect(heading(page, "ยืนยันอีเมลแล้ว")).toBeVisible();
  await letMinutePass(owner.email);

  const other = await otherBrowser(browser);
  const again = { ...person(), email: owner.email };
  await signUp(other, again);
  await expect(other.getByText("t•••@example.com")).toBeVisible();
  await expect(other.getByText(/ส่งอีเมลอีกครั้งได้ใน \d+ วินาที/)).toBeVisible();
  expect((await accounts(again))[0].user_id).toBeNull();
  const box = await mails(owner.email);
  expect(box.map((m) => m.Subject)).toEqual(["อีเมลนี้มีบัญชี BOS อยู่แล้ว", "ยืนยันอีเมลของคุณกับ BOS"]);
  expect(box[0].Text).toContain(owner.username);
  await logIn(other, again.username, again.password);
  await expect(other.getByText("username หรือรหัสผ่านไม่ถูกต้อง ลองอีกครั้ง")).toBeVisible();
  await other.context().close();
});

test("the email can be sent again after 60 seconds, not before", async ({ page }) => {
  await page.clock.install();
  const who = person();
  await signUp(page, who);
  const again = page.getByRole("button", { name: "ส่งอีเมลอีกครั้ง" });
  await expect(page.getByText(/ส่งอีเมลอีกครั้งได้ใน (60|5\d) วินาที/)).toBeVisible();
  await expect(again).toHaveCount(0);
  await page.clock.fastForward(61_000);

  // The server keeps the same rule for someone whose clock is wrong.
  await again.click();
  await expect(page.getByText(/ส่งอีเมลอีกครั้งได้ใน \d+ วินาที/)).toBeVisible();
  expect(await mails(who.email)).toHaveLength(1);

  await letMinutePass(who.email);
  await page.reload();
  await again.click();
  await expect(page.getByText(/ส่งอีเมลอีกครั้งได้ใน (60|5\d) วินาที/)).toBeVisible();
  const sent = await links(who.email);
  expect(sent).toHaveLength(2);
  await page.goto(sent[1]);
  await expect(heading(page, "ยืนยันอีเมลแล้ว")).toBeVisible();
});

test("a link older than 24 hours is replaced by a new one, on any device", async ({ page, browser }) => {
  const who = person();
  await signUp(page, who);
  const [link] = await links(who.email);
  const [row] = await accounts(who);
  await db.from("email_links").update({ expires_at: new Date(Date.now() - 1000).toISOString() }).eq("username_id", row.id).throwOnError();
  await letMinutePass(who.email);

  const other = await otherBrowser(browser);
  await other.goto(link);
  await expect(heading(other, "ลิงก์นี้ใช้ไม่ได้แล้ว")).toBeVisible();
  await other.getByRole("button", { name: "ส่งลิงก์ใหม่" }).click();
  await expect(heading(other, "ไปกดลิงก์ในอีเมล")).toBeVisible();
  const [fresh] = await links(who.email);
  expect(fresh).not.toBe(link);
  await other.goto(fresh);
  await expect(heading(other, "ยืนยันอีเมลแล้ว")).toBeVisible();
  await other.context().close();
});

test("without a sign up, the waiting page leads to login", async ({ page }) => {
  await page.goto("/verify");
  await expect(page).toHaveURL("/login");
  for (const token of ["", "?token=wrong", "?token=a&token=b", "?token=%00"]) {
    await page.goto(`/verify/link${token}`);
    await expect(heading(page, "ลิงก์นี้ใช้ไม่ได้แล้ว")).toBeVisible();
  }
  await page.getByRole("button", { name: "ส่งลิงก์ใหม่" }).click();
  await expect(page).toHaveURL("/login");
});

test("when email does not work, the page says so and lets people try again", async ({ page }) => {
  const who = person();
  await signUp(page, who);
  await letMinutePass(who.email);
  // The same browser and database, on the server without email.
  await page.goto(`${BROKEN}/verify`);
  await page.getByRole("button", { name: "ส่งอีเมลอีกครั้ง" }).click();
  await expect(page.getByText("ส่งอีเมลไม่สำเร็จ เพราะระบบส่งอีเมลขัดข้อง")).toBeVisible();
  await page.goto("/verify");
  await page.getByRole("button", { name: "ส่งอีเมลอีกครั้ง" }).click();
  await expect(page.getByText("เราส่งลิงก์ยืนยันไปที่")).toBeVisible();
  expect(await links(who.email)).toHaveLength(2);
});

test("sign up stays closed until it is switched on", async ({ page }) => {
  await page.goto(`${BROKEN}/signup`);
  await expect(page.getByText("ยังไม่เปิดให้สมัคร")).toBeVisible();
  await expect(page.getByRole("textbox")).toHaveCount(0);
});

test("losing the connection keeps the form", async ({ page, context }) => {
  const who = person();
  await page.goto("/signup");
  await fill(page, who);
  await context.setOffline(true);
  await submit(page);
  await expect(page.getByText("สมัครไม่สำเร็จ ลองอีกครั้ง")).toBeVisible();
  await context.setOffline(false);
  await submit(page);
  await expect(heading(page, "ไปกดลิงก์ในอีเมล")).toBeVisible();
});

test("the policy can be read before signing up, and the form is still filled in", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByRole("link", { name: "นโยบายความเป็นส่วนตัว" })).toBeVisible();
  await page.getByRole("link", { name: "สมัครด้วย username" }).click();
  await expect(heading(page, "สมัครด้วย username")).toBeVisible(); // login has a Username field too
  await fill(page, { ...person(), username: "kept_name" });
  const policy = page.getByRole("link", { name: "นโยบายความเป็นส่วนตัว" });
  const button = page.getByRole("button", { name: "สมัคร", exact: true });
  expect((await policy.boundingBox())!.y).toBeLessThan((await button.boundingBox())!.y);
  await policy.click();
  await expect(heading(page, "นโยบายความเป็นส่วนตัว")).toBeVisible();
  for (const text of ["ปรับปรุงล่าสุด 29 ธ.ค. 2569", "privacy@example.com", "วิธีลบข้อมูล", "ผู้ดูแลระบบของ BOS", "ข้อความในหน้านี้เป็นตัวอย่าง"]) {
    await expect(page.getByText(text)).toBeVisible();
  }
  await page.getByRole("button", { name: "กลับ" }).first().click();
  await expect(field(page, "Username")).toHaveValue("kept_name");
  await expect(field(page, "รหัสผ่าน")).toHaveValue("");
});

test("the password can be shown and hidden", async ({ page }) => {
  await page.goto("/signup");
  const eye = page.getByRole("button", { name: "แสดงรหัสผ่าน" });
  await expect(field(page, "รหัสผ่าน")).toHaveAttribute("type", "password");
  await eye.click();
  await expect(field(page, "รหัสผ่าน")).toHaveAttribute("type", "text");
  await expect(eye).toHaveAttribute("aria-pressed", "true");
});

test("every size fits, and everything is big enough to press", async ({ page }) => {
  await signUp(page, { ...person(), email: `${"long".repeat(10)}${Date.now()}@${"very-long-name.".repeat(8)}example.com` });
  for (const width of [360, 768, 1023, 1024, 1280]) {
    await page.setViewportSize({ width, height: 740 });
    for (const path of ["/signup", "/login", "/verify", "/verify/link?token=x", "/privacy"]) {
      await page.goto(path);
      const at = `${path} at ${width}`;
      await expect(page.getByRole("heading", { level: 1 }), at).toBeVisible();
      if (path === "/signup") await submit(page);
      expect(await page.evaluate(() => document.documentElement.scrollWidth), at).toBeLessThanOrEqual(width);
      const small = await page.locator("a:visible, button:visible, input:visible").evaluateAll((all) =>
        all.filter((e) => e.getBoundingClientRect().height < 44 || e.getBoundingClientRect().width < 44).map((e) => e.textContent),
      );
      expect(small, `${at}: too small to press`).toEqual([]);
    }
  }
});

test("visitors cannot reach accounts or create one around the form", async ({ request }) => {
  const url = process.env.SUPABASE_URL!;
  const headers = { apikey: process.env.SUPABASE_PUBLISHABLE_KEY! };
  for (const table of ["profiles", "usernames", "email_links", "email_sends"]) {
    expect((await request.get(`${url}/rest/v1/${table}`, { headers })).ok(), table).toBe(false);
  }
  const data = { p_username: "abc", p_email: "a@example.com", p_browser: "x" };
  expect((await request.post(`${url}/rest/v1/rpc/claim_username`, { headers, data })).ok()).toBe(false);
  const direct = await request.post(`${url}/auth/v1/signup`, { headers, data: { email: person().email, password: "a-password" } });
  expect(direct.ok()).toBe(false);
});
