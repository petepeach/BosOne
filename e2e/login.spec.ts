import { expect, test, type Page } from "@playwright/test";
import { BROKEN, db, field, fill, heading, invalid, links, logIn, member, otherBrowser, person, submit } from "./people";

const WRONG = "username หรือรหัสผ่านไม่ถูกต้อง ลองอีกครั้ง";
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const menu = (page: Page, name: string) => page.getByRole("navigation", { name: "เมนูหลัก" }).getByRole("link", { name, exact: true });
/** Logs in on the login page that is open now, without going to another address. */
async function logInHere(page: Page, who: { username: string; password: string }) {
  await expect(heading(page, "เข้าสู่ระบบ")).toBeVisible();
  await field(page, "Username").fill(who.username);
  await field(page, "รหัสผ่าน").fill(who.password);
  await button(page, "เข้าสู่ระบบ").click();
}
const sessions = async (id: string) => (await db.from("sessions").select("token_hash, expires_at").eq("user_id", id).throwOnError()).data!;
const expire = (id: string) =>
  db.from("sessions").update({ expires_at: new Date(Date.now() - 1000).toISOString() }).eq("user_id", id).throwOnError();

test("with a message on the page, the menu does not cover the login button on a phone", async ({ page }) => {
  test.slow(); // 18 pages
  // BROKEN has sign up closed, so it has no LINE, Google or Facebook buttons and the login button is higher up.
  for (const site of ["", BROKEN]) {
    for (const message of ["reset", "confirmed", "failed"]) {
      for (const height of [740, 640, 844]) {
        await page.setViewportSize({ width: 360, height });
        await page.goto(`${site}/login?${message}=1`);
        const at = `${site || "all ways"}, ${message}, ${height} px`;
        await expect(button(page, "เข้าสู่ระบบ"), at).toBeEnabled();
        const gap = () => page.evaluate(() => {
          const press = document.querySelector("form .button.primary")!.getBoundingClientRect();
          const bar = document.querySelector(".bottom-menu")!.getBoundingClientRect();
          return Math.max(bar.top - press.bottom, press.top - bar.bottom);
        });
        await expect.poll(gap, { message: at }).toBeGreaterThan(0);
        await expect(page.locator(".note"), at).toBeInViewport({ ratio: 1 });
      }
    }
  }
});

test("the account page asks to log in, returns there, and shows who it is", async ({ page }) => {
  const who = await member();
  await page.goto("/courts");
  await menu(page, "บัญชี").click();
  await expect(page).toHaveURL("/login?for=account&next=%2Faccount");
  await expect(page.getByText("เข้าสู่ระบบเพื่อดูบัญชีของคุณ")).toBeVisible();
  await expect(menu(page, "บัญชี")).toHaveAttribute("aria-current", "page");

  await logInHere(page, { ...who, username: who.username.toUpperCase() }); // capitals do not matter
  await expect(heading(page, "บัญชีของฉัน")).toBeVisible();
  await expect(page).toHaveURL("/account");
  await expect(page.getByText(who.name)).toBeVisible();
  await expect(page.getByText(`Username: ${who.username}`)).toBeVisible();
  await expect(page.getByText(who.email)).toHaveCount(0);

  // Back skips the login page. Opening it again leads on.
  await page.goBack();
  await expect(heading(page, "ค้นหาสนาม")).toBeVisible();
  await page.goto("/login?next=/account");
  await expect(page).toHaveURL("/account");
});

test("a guest is sent to login at once, without a second reload", async ({ page, request }) => {
  const answer = await request.get("/account?x=1", { maxRedirects: 0 });
  expect(answer.status()).toBe(307);
  expect(answer.headers().location).toContain("/login?for=account&next=%2Faccount%3Fx%3D1");
  await page.goto("/account");
  await field(page, "Username").fill("typing");
  await page.waitForTimeout(2500); // the delayed reload came after one second
  await expect(field(page, "Username")).toHaveValue("typing");
});

test("login without a page to return to opens the home page and lasts 30 days", async ({ page, context }) => {
  const who = await member();
  await logIn(page, who.username, who.password);
  await expect(page).toHaveURL("/");
  const cookie = (await context.cookies()).find((c) => c.name === "bos_session")!;
  expect(cookie).toMatchObject({ httpOnly: true, sameSite: "Lax" });
  const days = (time: number) => (time - Date.now()) / 86_400_000;
  expect(days(cookie.expires * 1000)).toBeCloseTo(30, 1);
  const [saved] = await sessions(who.id);
  expect(days(Date.parse(saved.expires_at))).toBeCloseTo(30, 1);
  expect(saved.token_hash).not.toContain(cookie.value);

  // The server decides, even when the browser still has the cookie.
  await page.goto("/account");
  await expect(heading(page, "บัญชีของฉัน")).toBeVisible();
  await expire(who.id);
  await page.reload();
  await expect(heading(page, "เข้าสู่ระบบ")).toBeVisible();
});

test("a wrong username and a wrong password look the same, and trying again works", async ({ page }) => {
  const who = await member();
  await page.goto("/login?next=/account");
  await button(page, "เข้าสู่ระบบ").click();
  await invalid(page, "Username", "ใส่ username");
  await invalid(page, "รหัสผ่าน", "ใส่รหัสผ่าน");
  for (const wrong of [{ ...who, password: "wrong-password" }, { ...who, username: person().username }]) {
    await logInHere(page, wrong);
    await expect(page.locator(".note")).toHaveText(WRONG);
    await expect(page.locator(".note")).toBeInViewport({ ratio: 1 });
    await expect(field(page, "Username")).toHaveValue(wrong.username);
  }
  expect(await sessions(who.id)).toEqual([]);
  await logInHere(page, who);
  await expect(page).toHaveURL("/account");
});

test("a changed login link never leads to another site", async ({ page }) => {
  const who = await member();
  for (const next of ["https://example.com", "//example.com", "/\\example.com", "/%09/example.com", "/..//example.com", "javascript:alert(1)", "/login"]) {
    await page.context().clearCookies();
    await page.goto(`/login?next=${next.startsWith("/%") ? next : encodeURIComponent(next)}`);
    await logInHere(page, who);
    await expect(page, next).toHaveURL("/");
  }
});

test("log out ends this browser only, and Back does not bring the account back", async ({ page, browser }) => {
  const who = await member();
  const computer = await otherBrowser(browser);
  await logIn(page, who.username, who.password);
  await expect(page).toHaveURL("/");
  await logIn(computer, who.username, who.password);
  await expect(computer).toHaveURL("/");
  for (const p of [page, computer]) {
    await p.goto("/account");
    await expect(p.getByText(who.name)).toBeVisible();
  }

  await page.goto("/demo-form");
  await field(page, "ข้อความ").fill("สวัสดี");
  await button(page, "บันทึก").click();
  await expect(page.getByText(`${who.name} บันทึก: สวัสดี`)).toBeVisible();
  await menu(page, "บัญชี").click();
  await expect(heading(page, "บัญชีของฉัน")).toBeVisible();
  const opened: string[] = [];
  page.on("framenavigated", (frame) => opened.push(new URL(frame.url()).pathname));
  await button(page, "ออกจากระบบ").click();
  await expect(page).toHaveURL("/");
  await expect(heading(page, "ค้นหาสนาม แบดมินตัน")).toBeVisible();
  expect(opened.filter((path) => path !== "/")).toEqual([]); // straight home, not past the login page
  await page.goBack();
  await expect(heading(page, "เข้าสู่ระบบ")).toBeVisible();
  await expect(page.getByText(who.name)).toHaveCount(0);

  await computer.reload();
  await expect(computer.getByText(who.name)).toBeVisible();
  expect(await sessions(who.id)).toHaveLength(1);
  await computer.context().close();
});

test("a form that was open when login ended is refused, then comes back filled in", async ({ page, context }) => {
  const who = await member();
  await page.goto("/login?next=/demo-form");
  await logInHere(page, who);
  await expect(heading(page, "ฟอร์มทดสอบ")).toBeVisible();

  // Once because time is up, once because of a log out in another tab.
  const other = await context.newPage();
  for (const end of [
    () => expire(who.id),
    async () => {
      await other.goto("/account");
      await button(other, "ออกจากระบบ").click();
      await expect(other).toHaveURL("/");
    },
  ]) {
    await field(page, "ข้อความ").fill("พิมพ์ไว้แล้ว");
    await end();
    await button(page, "บันทึก").click();
    await expect(page).toHaveURL("/login?next=%2Fdemo-form");
    await logInHere(page, who);
    await expect(field(page, "ข้อความ")).toHaveValue("พิมพ์ไว้แล้ว");
    await expect(page.getByText("บันทึก:")).toHaveCount(0);
    await button(page, "บันทึก").click();
    await expect(page.getByText(`${who.name} บันทึก: พิมพ์ไว้แล้ว`)).toBeVisible();
  }
  // Used once: a later visit starts empty.
  await page.reload();
  await expect(field(page, "ข้อความ")).toHaveValue("");
});

test("a kept form is never shown to another person who logs in in the same tab", async ({ page }) => {
  const [who, other] = [await member(), await member()];
  await page.goto("/login?next=/demo-form");
  await logInHere(page, who);
  await field(page, "ข้อความ").fill("ของคนแรก");
  await expire(who.id);
  await button(page, "บันทึก").click();
  await expect(page).toHaveURL("/login?next=%2Fdemo-form");
  await logInHere(page, other);
  await expect(heading(page, "ฟอร์มทดสอบ")).toBeVisible();
  await expect.poll(() => page.evaluate(() => sessionStorage.length)).toBe(0);
  await expect(field(page, "ข้อความ")).toHaveValue("");
});

test("signing up on the way to a page still leads to that page", async ({ page, browser }) => {
  const who = person();
  await page.goto("/account");
  await page.getByRole("link", { name: "สมัครด้วย username" }).click();
  await expect(heading(page, "สมัครด้วย username")).toBeVisible();
  await fill(page, who);
  await submit(page);
  await expect(page).toHaveURL("/verify?next=%2Faccount");
  // The email is opened on another device, and login works on both.
  const phone = await otherBrowser(browser);
  await phone.goto((await links(who.email))[0]);
  await phone.getByRole("link", { name: "ไปหน้า login" }).click();
  await logInHere(phone, who);
  await expect(phone).toHaveURL("/account");
  await page.getByRole("link", { name: "ไปหน้า login" }).click();
  await logInHere(page, who);
  await expect(page).toHaveURL("/account");
  await expect(page.getByText(who.name)).toBeVisible();
  await phone.context().close();
});

test("a failed log out says so, and the person stays logged in", async ({ page, context }) => {
  const who = await member();
  await page.goto("/account");
  await logInHere(page, who);
  await expect(heading(page, "บัญชีของฉัน")).toBeVisible();
  await context.setOffline(true);
  await button(page, "ออกจากระบบ").click();
  await expect(page.getByText("ออกจากระบบไม่สำเร็จ ลองอีกครั้ง")).toBeVisible();
  await context.setOffline(false);
  await button(page, "ออกจากระบบ").click();
  await expect(page).toHaveURL("/");
});

test("made-up cookies are guests, and visitors cannot read who is logged in", async ({ page, context, request }) => {
  for (const value of ["x", "a".repeat(43), "%00"]) {
    await context.addCookies([{ name: "bos_session", value, url: page.url() === "about:blank" ? process.env.SITE_URL! : page.url() }]);
    await page.goto("/account");
    await expect(heading(page, "เข้าสู่ระบบ")).toBeVisible();
  }
  const headers = { apikey: process.env.SUPABASE_PUBLISHABLE_KEY! };
  const url = `${process.env.SUPABASE_URL}/rest/v1`;
  expect((await request.get(`${url}/sessions`, { headers })).ok()).toBe(false);
  expect((await request.post(`${url}/rpc/session_member`, { headers, data: { p_token_hash: "x" } })).ok()).toBe(false);
});

test("the test form does not exist on a real site", async ({ page }) => {
  await page.goto(`${BROKEN}/demo-form`);
  await expect(heading(page, "ไม่พบหน้านี้")).toBeVisible();
});

test("errors show in full above the menu", async ({ page }) => {
  await page.goto("/signup");
  await fill(page, { ...person(), password: "short" });
  await field(page, "รหัสผ่าน").press("Enter");
  const error = page.locator("#password-error");
  await expect(error).toBeInViewport({ ratio: 1 });
  const bottom = page.locator(".bottom-menu");
  if (await bottom.isVisible()) {
    const box = (await error.boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual((await bottom.boundingBox())!.y);
  }
  expect((await field(page, "รหัสผ่าน").boundingBox())!.y).toBeGreaterThanOrEqual(0);
});

test("the account page fits every size, also with a long name", async ({ page }) => {
  const who = await member();
  await db.from("profiles").update({ display_name: "W".repeat(30) }).eq("id", who.id).throwOnError();
  await page.goto("/account");
  await logInHere(page, who);
  for (const width of [360, 768, 1023, 1024, 1280]) {
    await page.setViewportSize({ width, height: 740 });
    await expect(page.getByText("W".repeat(30))).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth), `${width}`).toBeLessThanOrEqual(width);
    const small = await page.locator("a:visible, button:visible").evaluateAll((all) =>
      all.filter((e) => e.getBoundingClientRect().height < 44 || e.getBoundingClientRect().width < 44).map((e) => e.textContent));
    expect(small, `${width}: too small to press`).toEqual([]);
  }
});

test("a form pressed before the page is ready never puts the password in the address", async ({ browser }) => {
  // Without scripts, the page stays as it is in its first moments.
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  for (const [path, name] of [["/login", "เข้าสู่ระบบ"], ["/signup", "สมัคร"]]) {
    await page.goto(path);
    await field(page, "Username").fill("mind_01");
    await field(page, "รหัสผ่าน").fill("a-password");
    await field(page, "รหัสผ่าน").press("Enter");
    await expect(button(page, name)).toBeDisabled();
    await expect(page.locator("form")).toHaveAttribute("method", "post");
    await expect(page).toHaveURL(path);
    await expect(field(page, "รหัสผ่าน")).toHaveValue("a-password");
  }
  await context.close();
});
