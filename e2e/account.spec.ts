import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { expect, test, type Page } from "@playwright/test";
import { accounts, db, field, fill, heading, invalid, links, logIn, member, otherBrowser, person, resetLinks, signUp } from "./people";
import { menu, pageWidth, tooSmall } from "./helpers";

const NAME = "ชื่อที่แสดง";
const CONFIRM = 'พิมพ์ "ลบบัญชี" เพื่อยืนยัน';
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const link = (page: Page, name: string) => page.getByRole("link", { name, exact: true });
const nameOf = async (id: string) =>
  (await db.from("profiles").select("display_name").eq("id", id).maybeSingle().throwOnError()).data?.display_name;
const expire = (id: string) =>
  db.from("sessions").update({ expires_at: new Date(Date.now() - 1000).toISOString() }).eq("user_id", id).throwOnError();

/** Logs in and opens an account page. */
async function open(page: Page, who: { username: string; password: string }, path = "/account") {
  await logIn(page, who.username, who.password);
  await expect(page).toHaveURL("/");
  await page.goto(path);
}

test("AC-LG-013-1 and 2: the name can be changed, and every page shows the new one", async ({ page }) => {
  const who = await member();
  await open(page, who);
  await expect(page.getByText(`Username: ${who.username}`)).toBeVisible();
  await link(page, "แก้ชื่อที่แสดง").click();
  await expect(heading(page, "แก้ชื่อที่แสดง")).toBeVisible();
  await expect(field(page, NAME)).toHaveValue(who.name);
  await field(page, NAME).fill("  ชื่อใหม่ <b>  ");
  await button(page, "บันทึก").click();
  await expect(page).toHaveURL("/account");
  await expect(page.locator(".who strong")).toHaveText("ชื่อใหม่ <b>");
  expect(await nameOf(who.id)).toBe("ชื่อใหม่ <b>");

  // Back never brings the old name back.
  await page.goBack();
  await expect(page.locator(".who strong")).toHaveText("ชื่อใหม่ <b>");
});

test("AC-LG-013-3 and 5: an empty or too long name is not saved, 30 letters are", async ({ page }) => {
  const who = await member();
  await open(page, who, "/account/name");
  for (const [name, message] of [["", "ใส่ชื่อที่แสดง"], ["   ", "ใส่ชื่อที่แสดง"], ["ก".repeat(31), "ชื่อที่แสดงยาวได้ไม่เกิน 30 ตัว"]]) {
    await field(page, NAME).fill(name);
    await button(page, "บันทึก").click();
    await invalid(page, NAME, message);
    await expect(field(page, NAME)).toHaveValue(name);
    await expect(field(page, NAME)).toBeFocused();
  }
  expect(await nameOf(who.id)).toBe(who.name);
  await field(page, NAME).fill("ก".repeat(30));
  await button(page, "บันทึก").click();
  await expect(page).toHaveURL("/account");
  expect(await nameOf(who.id)).toBe("ก".repeat(30));
});

test("AC-LG-013-4: when saving fails nothing changes, and trying again works", async ({ page, context }) => {
  const who = await member();
  await open(page, who, "/account/name");
  await field(page, NAME).fill("ชื่อใหม่");
  await context.setOffline(true);
  await button(page, "บันทึก").click();
  await expect(page.getByText("บันทึกไม่สำเร็จ ยังไม่มีอะไรเปลี่ยน ลองอีกครั้ง")).toBeVisible();
  expect(await nameOf(who.id)).toBe(who.name);
  await context.setOffline(false);
  await button(page, "บันทึก").click();
  await expect(page).toHaveURL("/account");
  await expect(page.getByText("ชื่อใหม่")).toBeVisible();
});

test("when login ends while changing the name, the new name is still there after login", async ({ page, context }) => {
  const who = await member();
  await open(page, who, "/account/name");
  // Once while the browser still has its cookie, once without.
  for (const end of [() => expire(who.id), () => context.clearCookies()]) {
    await field(page, NAME).fill("พิมพ์ไว้แล้ว");
    await end();
    await button(page, "บันทึก").click();
    await expect(page).toHaveURL("/login?for=account&next=%2Faccount%2Fname");
    await field(page, "Username").fill(who.username);
    await field(page, "รหัสผ่าน").fill(who.password);
    await button(page, "เข้าสู่ระบบ").click();
    await expect(field(page, NAME)).toHaveValue("พิมพ์ไว้แล้ว");
    expect(await nameOf(who.id)).toBe(who.name);
  }
});

test("a new name that was kept is never shown to another person in the same tab", async ({ page, context }) => {
  const [who, other] = [await member(), await member()];
  await open(page, who, "/account/name");
  await field(page, NAME).fill("ชื่อของคนแรก");
  await context.clearCookies();
  await button(page, "บันทึก").click();
  await expect(page).toHaveURL("/login?for=account&next=%2Faccount%2Fname");
  await field(page, "Username").fill(other.username);
  await field(page, "รหัสผ่าน").fill(other.password);
  await button(page, "เข้าสู่ระบบ").click();
  await expect(page).toHaveURL("/account/name");
  await expect.poll(() => page.evaluate(() => sessionStorage.length)).toBe(0);
  await expect(field(page, NAME)).toHaveValue(other.name);
});

test("an account with a group is not deleted", async ({ page }) => {
  const who = await member();
  const { data: court } = await db.from("courts").select("id").eq("is_hidden", false).limit(1).single().throwOnError();
  await db.rpc("create_group", {
    p_organizer: who.id, p_request: randomUUID(), p_name: "ก๊วนทดสอบ", p_court: court!.id, p_date: "2099-01-01",
    p_skill: null, p_fee: null, p_contact: null, p_periods: [{ start: "19:00", end: "20:00", courts: 1, capacity: 4 }],
  }).throwOnError();
  await open(page, who, "/account/delete");
  await field(page, CONFIRM).fill("ลบบัญชี");
  await field(page, CONFIRM).press("Enter");
  await expect(page.locator(".note")).toBeVisible();
  expect(await nameOf(who.id)).toBe(who.name);
  expect((await db.from("groups").select("id").eq("organizer_id", who.id).throwOnError()).data).toHaveLength(1);
});

test("AC-LG-014-1 and 2: deleting says what happens first and needs the right word", async ({ page }) => {
  const who = await member();
  await open(page, who);
  await link(page, "ลบบัญชี").click();
  await expect(heading(page, "ลบบัญชีของคุณ?")).toBeVisible();
  await expect(page.getByText("ลบแล้วเปิดกลับไม่ได้")).toBeVisible();
  await expect(page.getByText("ข้อมูลบัญชีของคุณจะถูกลบ")).toBeVisible();
  for (const word of ["", "ลบ", "ลบบัญชีของฉัน"]) {
    await field(page, CONFIRM).fill(word);
    await field(page, CONFIRM).press("Enter");
    await invalid(page, CONFIRM, 'พิมพ์ "ลบบัญชี" ให้ตรง บัญชีของคุณยังอยู่');
  }
  await link(page, "ไม่ลบ").click();
  await expect(heading(page, "บัญชีของฉัน")).toBeVisible();
  await expect(page.getByText(who.name)).toBeVisible();
  expect(await accounts(who)).toHaveLength(1);
});

test("AC-LG-014-3 and 6: the account is gone everywhere, on every device", async ({ page, browser }) => {
  const who = await member();
  const computer = await otherBrowser(browser);
  await open(computer, who);
  await expect(computer.getByText(who.name)).toBeVisible();
  await open(page, who);
  await link(page, "ลบบัญชี").click();
  await expect(heading(page, "ลบบัญชีของคุณ?")).toBeVisible();
  const opened: string[] = [];
  page.on("framenavigated", (frame) => opened.push(new URL(frame.url()).pathname));
  await field(page, CONFIRM).fill("ลบบัญชี");
  await button(page, "ลบบัญชีของฉัน").click();
  await expect(page).toHaveURL("/");
  expect(opened.filter((path) => path !== "/")).toEqual([]); // straight home, not past the login page
  expect((await page.context().cookies()).filter((c) => c.name === "bos_session")).toEqual([]);

  expect((await db.auth.admin.getUserById(who.id)).data.user).toBeNull();
  expect(await nameOf(who.id)).toBeUndefined();
  expect(await accounts(who)).toEqual([]);
  await computer.reload();
  await expect(heading(computer, "เข้าสู่ระบบ")).toBeVisible();
  await computer.context().close();

  await page.goBack();
  await expect(heading(page, "เข้าสู่ระบบ")).toBeVisible();
  await logIn(page, who.username, who.password);
  await expect(page.getByText("username หรือรหัสผ่านไม่ถูกต้อง ลองอีกครั้ง")).toBeVisible();
  // Someone may sign up with the same username and email.
  await signUp(page, who);
});

test("AC-LG-014-6: nothing is left of a link for a new password, and the link is dead", async ({ page }) => {
  const who = await member();
  await page.goto("/forgot");
  await field(page, "อีเมล").fill(who.email);
  await button(page, "ส่งลิงก์").click();
  await expect.poll(() => resetLinks(who.email)).toHaveLength(1);
  const [{ id }] = await accounts(who);
  const left = async () => [
    (await db.from("reset_links").select("token_hash").eq("username_id", id).throwOnError()).data!.length,
    (await db.from("email_sends").select("email").like("email", `%${who.email}`).throwOnError()).data!.length,
  ];
  expect(await left()).toEqual([1, 1]);

  await open(page, who, "/account/delete");
  await field(page, CONFIRM).fill("ลบบัญชี");
  await button(page, "ลบบัญชีของฉัน").click();
  await expect(page).toHaveURL("/");
  expect(await left()).toEqual([0, 0]);
  await page.goto((await resetLinks(who.email))[0]);
  await expect(heading(page, "ลิงก์นี้ใช้ไม่ได้แล้ว")).toBeVisible();
});

test("an Admin can delete their account, and the courts stay", async ({ page }) => {
  const who = await member();
  await db.from("profiles").update({ is_admin: true }).eq("id", who.id).throwOnError();
  await open(page, who);
  await expect(link(page, "ดูแลข้อมูลสนาม")).toBeVisible();
  await expect(link(page, "แก้ชื่อที่แสดง")).toBeVisible();
  await link(page, "ลบบัญชี").click();
  await field(page, CONFIRM).fill("ลบบัญชี");
  await button(page, "ลบบัญชีของฉัน").click();
  await expect(page).toHaveURL("/");
  expect(await nameOf(who.id)).toBeUndefined();
  await page.goto("/courts");
  await expect(page.locator(".court").first()).toBeVisible();
  await page.goto("/admin/courts");
  await expect(heading(page, "เข้าสู่ระบบ")).toBeVisible();
});

test("AC-LG-014-7: when deleting fails nothing changes, and trying again works", async ({ page, context }) => {
  const who = await member();
  await open(page, who, "/account/delete");
  await field(page, CONFIRM).fill("ลบบัญชี");
  await context.setOffline(true);
  await button(page, "ลบบัญชีของฉัน").click();
  await expect(page.getByText("ลบบัญชีไม่สำเร็จ ยังไม่มีอะไรเปลี่ยน ลองอีกครั้ง")).toBeVisible();
  await expect(field(page, CONFIRM)).toHaveValue("ลบบัญชี");
  expect(await accounts(who)).toHaveLength(1);
  await context.setOffline(false);
  await button(page, "ลบบัญชีของฉัน").click();
  await expect(page).toHaveURL("/");
  expect(await accounts(who)).toEqual([]);
});

test("when login ended, deleting asks to log in again and deletes nothing", async ({ page }) => {
  const who = await member();
  await open(page, who, "/account/delete");
  await field(page, CONFIRM).fill("ลบบัญชี");
  await expire(who.id);
  await button(page, "ลบบัญชีของฉัน").click();
  await expect(page).toHaveURL("/login?for=account&next=%2Faccount%2Fdelete");
  expect(await accounts(who)).toHaveLength(1);
});

test("another site cannot log people out or delete their account", async ({ page, context }) => {
  const who = await member();
  await open(page, who);
  const site = process.env.SITE_URL!.replace(/:\d+$/, `:${process.env.PORT ?? 3177}`);
  const evil = createServer((request, response) => {
    response.setHeader("content-type", "text/html; charset=utf-8");
    response.end(`<form method="post" action="${site}${request.url}"><input name="confirm" value="ลบบัญชี"><button>x</button></form>`);
  });
  await new Promise<void>((done) => evil.listen(0, "127.0.0.1", done));
  try {
    for (const path of ["/logout", "/delete-account"]) {
      const other = await context.newPage();
      await other.goto(`http://127.0.0.1:${(evil.address() as AddressInfo).port}${path}`);
      const answer = other.waitForResponse((r) => r.url() === site + path);
      await other.getByRole("button").click();
      expect((await answer).status(), path).toBe(403);
      await other.close();
    }
  } finally {
    evil.close();
  }
  await page.goto("/account");
  await expect(page.getByText(who.name)).toBeVisible();
});

test("the sign up form is empty after a login, in this tab and in the one left open", async ({ page, context }) => {
  const who = person();
  await signUp(page, { ...who, email: person().email }); // a wrong email, fixed below
  await link(page, "สมัครใหม่").click();
  await expect(field(page, "Username")).toHaveValue(who.username); // kept while fixing it
  await fill(page, who);
  await button(page, "สมัคร").click();
  await expect(heading(page, "ไปกดลิงก์ในอีเมล")).toBeVisible();

  // The link opens another tab, and that one logs in.
  const mail = await context.newPage();
  await mail.goto((await links(who.email))[0]);
  await link(mail, "ไปหน้า login").click();
  await expect(heading(mail, "เข้าสู่ระบบ")).toBeVisible();
  await field(mail, "Username").fill(who.username);
  await field(mail, "รหัสผ่าน").fill(who.password);
  await button(mail, "เข้าสู่ระบบ").click();
  await expect(mail).toHaveURL("/");
  for (const tab of [mail, page]) {
    await tab.goto("/signup");
    await expect(button(tab, "สมัคร")).toBeEnabled();
    for (const label of ["Username", NAME, "อีเมล"]) await expect(field(tab, label)).toHaveValue("");
    expect(await tab.evaluate(() => JSON.stringify({ ...sessionStorage }))).not.toContain(who.email);
  }
});

test("guests are sent to login from both pages", async ({ page }) => {
  for (const path of ["/account/name", "/account/delete"]) {
    await page.goto(path);
    await expect(page).toHaveURL(`/login?for=account&next=${encodeURIComponent(path)}`);
  }
});

test("both pages fit every size", async ({ page }) => {
  await open(page, await member());
  for (const path of ["/account", "/account/name", "/account/delete"]) {
    await page.goto(path);
    if (path !== "/account") {
      await page.getByRole("textbox").fill(path.endsWith("name") ? "ก".repeat(31) : "x");
      await page.getByRole("textbox").press("Enter");
      await expect(page.locator(".error")).toBeVisible();
    }
    for (const width of [360, 768, 1023, 1024, 1280]) {
      await page.setViewportSize({ width, height: 740 });
      expect(await pageWidth(page), `${path} at ${width}`).toBeLessThanOrEqual(width);
      expect(await tooSmall(page), `${path} at ${width}: too small to press`).toEqual([]);
      await expect(menu(page).getByRole("link", { name: "บัญชี" })).toHaveAttribute("aria-current", "page");
    }
  }
});
