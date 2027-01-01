// Log in with LINE, Google and Facebook, played by scripts/pretend-login.mjs behind the real login service of Supabase.
import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { startApp } from "./faulty-app";
import { makeGroup, members } from "./group-data";
import { holdScripts, menu, pageWidth, tooSmall } from "./helpers";
import { BROKEN, accounts, db, field, heading, invalid, links, logIn, member, otherBrowser, person, signUp } from "./people";

const FAILED = "เข้าสู่ระบบไม่สำเร็จ ลองอีกครั้งหรือใช้วิธีอื่น";
const SEPARATE = "เคยสมัครด้วยวิธีไหน ให้ใช้วิธีเดิม เพราะแต่ละวิธีเป็นคนละบัญชี";
const IN_LINE = "ถ้าจะใช้ Google หรือ Facebook ให้เปิดหน้านี้ในเบราว์เซอร์";
const LINE_APP = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Safari Line/15.2.0";
const NAME_PAGE = /^ให้คนในก๊วน\s*เรียกคุณว่าอะไร$/;

const ALL = ["LINE", "Google", "Facebook"] as const;
type Way = (typeof ALL)[number];
type Outsider = { sub: string; name?: string; email?: string };
const outsider = (extra: Partial<Outsider> = {}): Outsider => ({ sub: randomUUID(), name: "Mind Demo", ...extra });
const way = (page: Page, name: Way) => page.getByRole("link", { name: `เข้าสู่ระบบด้วย ${name}` });
const save = (page: Page) => page.getByRole("button", { name: "บันทึกและไปต่อ" }).click();

/** Presses the button on the login page that is open, and answers on the page of LINE, Google or Facebook. */
async function use(page: Page, name: Way, who: Outsider, answer = "Allow") {
  await way(page, name).click();
  await expect(heading(page, `Pretend ${name}`)).toBeVisible();
  await page.getByLabel("Account").fill(who.sub);
  await page.getByLabel("Name").fill(who.name ?? "");
  await page.getByLabel("Email").fill(who.email ?? "");
  await page.getByRole("button", { name: answer }).click();
}
/** The accounts that Supabase made for this person. */
async function made(who: Outsider) {
  const { data, error } = await db.auth.admin.listUsers({ perPage: 1000 });
  if (error) throw error;
  return data.users.filter((user) => user.user_metadata.sub === who.sub);
}

for (const name of ALL) {
  test(`${name}: the first time asks for a name, the next time returns straight to the page`, async ({ page, browser }) => {
    const who = outsider();
    await page.goto("/account");
    await expect(page.getByText(SEPARATE)).toBeVisible();
    await expect(page.getByText("เข้าสู่ระบบเพื่อดูบัญชีของคุณ")).toBeVisible();
    await use(page, name, who);

    await expect(heading(page, NAME_PAGE)).toBeVisible();
    await expect(page.getByText(`เราใส่ชื่อจาก ${name} ไว้ให้ เปลี่ยนเป็นชื่อเล่นได้`)).toBeVisible();
    await expect(field(page, "ชื่อที่แสดง")).toHaveValue("Mind Demo");
    await expect(page.getByRole("link", { name: "นโยบายความเป็นส่วนตัว" })).toBeVisible();
    await field(page, "ชื่อที่แสดง").fill("มายด์");
    await save(page);
    await expect(page).toHaveURL("/account");
    await expect(page.getByText("มายด์")).toBeVisible();
    await expect(page.locator(".method")).toHaveText(`วิธี login${name}`);
    await expect(page.getByText("Mind Demo")).toHaveCount(0);

    // Another device, and the name over there has changed: the same account, with the name chosen here.
    const other = await otherBrowser(browser);
    await other.goto("/login?next=/account");
    await use(other, name, { ...who, name: "Changed" });
    // Without what Facebook adds to the address.
    await expect(other).toHaveURL("/account");
    await expect(other.getByText("มายด์")).toBeVisible();
    await other.context().close();
    const [account, ...more] = await made(who);
    expect(more).toEqual([]);
    expect(account.email ?? "").toBe("");
  });
}

for (const name of ["LINE", "Google"] as const) {
  test(`AC-GS-008-2: someone from ${name} sees the names of a group only when they are in it`, async ({ page }) => {
    const [organizer] = await members("ต้นลับ");
    const group = await makeGroup(organizer, { contact: "secret-contact" });
    const who = outsider();
    await page.goto(`/login?next=/groups/${group.id}`);
    await use(page, name, who);
    await field(page, "ชื่อที่แสดง").fill("มายด์");
    await save(page);
    await expect(heading(page, group.name)).toBeVisible();
    await expect(page.getByText("เข้าร่วมแล้วจึงเห็นรายชื่อและช่องทางติดต่อ")).toBeVisible();
    const sent = async () => (await (await page.request.get(`/groups/${group.id}`)).text())
      + (await (await page.request.get(`/groups/${group.id}`, { headers: { RSC: "1" } })).text());
    const html = await sent();
    for (const secret of ["ต้นลับ", "secret-contact", organizer.id]) expect(html).not.toContain(secret);

    const [{ id }] = await made(who);
    const period = await db.from("group_periods").select("id").eq("group_id", group.id).single().throwOnError();
    await db.from("group_people").insert({ period_id: period.data.id, user_id: id }).throwOnError();
    await page.reload();
    await expect(page.locator(".people li")).toHaveText(["ตต้นลับคนจัดก๊วน", "มมายด์คุณ"]);
    expect(await sent()).toContain("secret-contact");
  });
}

for (const name of ["LINE", "Google"] as const) {
  test(`AC-GS-027-11: the chosen period is still ticked after the first login with ${name}`, async ({ page }) => {
    const [organizer] = await members("ต้น");
    const group = await makeGroup(organizer, { periods: [{ starts: "19:00", ends: "20:00" }, { starts: "20:00", ends: "22:00" }] });
    await page.goto(`/groups/${group.id}`);
    await page.getByRole("checkbox", { name: "20:00–22:00" }).check();
    await page.getByRole("button", { name: "เข้าร่วม 1 ช่วง" }).click();
    await expect(page.getByText("เข้าสู่ระบบเพื่อเข้าร่วมก๊วน")).toBeVisible();
    await use(page, name, outsider());
    await field(page, "ชื่อที่แสดง").fill("มายด์");
    await save(page);
    await expect(page.getByRole("checkbox", { name: "20:00–22:00" })).toBeChecked();
    await expect(page.getByRole("checkbox", { name: "19:00" })).not.toBeChecked();
    await expect(page.locator(".people li")).toHaveCount(0); // not in the group yet
    await page.getByRole("button", { name: "เข้าร่วม 1 ช่วง" }).click();
    await page.getByRole("tab", { name: "20:00–22:00" }).click();
    await expect(page.locator(".people li")).toHaveText(["ตต้นคนจัดก๊วน", "มมายด์คุณ"]);
  });
}

test("cancelling or a breakdown returns to login with a message, without an account", async ({ page }) => {
  const who = outsider();
  await page.goto("/account");
  for (const name of ["LINE", "Facebook"] as const) {
    for (const answer of ["Cancel", "Break down"]) {
      await use(page, name, who, answer);
      await expect(heading(page, "เข้าสู่ระบบ")).toBeVisible();
      await expect(page.locator(".note")).toHaveText(FAILED);
      await expect(page.getByText("เข้าสู่ระบบเพื่อดูบัญชีของคุณ")).toBeVisible();
    }
  }
  expect(await made(who)).toEqual([]);
  // Trying again still leads to the page.
  await use(page, "LINE", who);
  await save(page);
  await expect(page).toHaveURL("/account");
});

test("a username account stays apart from Google with the same email", async ({ page }) => {
  const first = await member();
  await page.goto("/login?next=/account");
  await use(page, "Google", outsider());
  await field(page, "ชื่อที่แสดง").fill("อีกบัญชี");
  await save(page);
  await expect(page).toHaveURL("/account");
  await expect(page.getByText("อีกบัญชี")).toBeVisible();
  await expect(page.getByText(first.username)).toHaveCount(0);

  // Even when Google is set up wrongly and sends the email, nobody gets into the username account.
  await page.context().clearCookies();
  await page.goto("/login?next=/account");
  await use(page, "Google", outsider({ email: first.email }));
  await expect(page.locator(".note")).toHaveText(FAILED);
  const { data } = await db.auth.admin.getUserById(first.id);
  expect(data.user!.identities!.map((identity) => identity.provider)).toEqual(["email"]);
  await logIn(page, first.username, first.password);
  await expect(page).toHaveURL("/");
});

test("Google first, then signing up with a username and the same email makes a second account", async ({ page, browser }) => {
  const second = person();
  const google = outsider({ name: "คนเดียวกัน" });
  await page.goto("/login?next=/account");
  await use(page, "Google", google);
  await save(page);
  await expect(page.getByText("คนเดียวกัน")).toBeVisible();

  // The email never reached us, also not when Google sends it: that login is refused and leaves nothing behind.
  const wrong = await otherBrowser(browser);
  await wrong.goto("/login");
  const sending = outsider({ email: second.email });
  await use(wrong, "Google", sending);
  await expect(wrong.locator(".note")).toHaveText(FAILED);
  expect(await made(sending)).toEqual([]);

  await signUp(wrong, second);
  await wrong.goto((await links(second.email))[0]);
  await expect(heading(wrong, "ยืนยันอีเมลแล้ว")).toBeVisible();
  await logIn(wrong, second.username, second.password);
  await expect(wrong).toHaveURL("/");
  await wrong.goto("/account");
  await expect(wrong.getByText(`Username: ${second.username}`)).toBeVisible();
  const [row] = await accounts(second);
  expect(row.user_id).not.toBe((await made(google))[0].id);
  await wrong.context().close();
});

test("LINE, Google and Facebook are three accounts, also for the same person", async ({ page }) => {
  const who = outsider();
  for (const name of ALL) {
    await page.context().clearCookies();
    await page.goto("/login");
    await use(page, name, who);
    await expect(heading(page, NAME_PAGE)).toBeVisible();
  }
  expect(await made(who)).toHaveLength(3);
});

test("the name is needed, has at most 30 characters, and may be missing at LINE", async ({ page }) => {
  const long = "ก".repeat(31);
  await page.goto("/login?next=/account");
  await use(page, "LINE", outsider({ name: long }));
  await expect(field(page, "ชื่อที่แสดง")).toHaveValue(long);
  await save(page);
  await invalid(page, "ชื่อที่แสดง", "ชื่อที่แสดงยาวได้ไม่เกิน 30 ตัว");
  await expect(field(page, "ชื่อที่แสดง")).toHaveValue(long);
  for (const empty of ["", "   "]) {
    await field(page, "ชื่อที่แสดง").fill(empty);
    await save(page);
    await invalid(page, "ชื่อที่แสดง", "ใส่ชื่อที่แสดง");
  }
  await field(page, "ชื่อที่แสดง").fill(long.slice(1));
  await save(page);
  await expect(page.getByText(long.slice(1))).toBeVisible();

  await page.context().clearCookies();
  await page.goto("/login");
  await use(page, "LINE", outsider({ name: "" }));
  await expect(field(page, "ชื่อที่แสดง")).toHaveValue("");
  await expect(page.getByText("เราใส่ชื่อจาก")).toHaveCount(0);
});

test("whoever leaves before choosing a name is asked again, and is nobody until then", async ({ page }) => {
  const who = outsider();
  await page.goto("/login");
  await use(page, "LINE", who);
  await expect(heading(page, NAME_PAGE)).toBeVisible();
  // Reading the policy keeps what was typed.
  await field(page, "ชื่อที่แสดง").fill("พิมพ์ไว้");
  await page.getByRole("link", { name: "นโยบายความเป็นส่วนตัว" }).click();
  await expect(heading(page, "นโยบายความเป็นส่วนตัว")).toBeVisible();
  await page.goBack();
  await expect(field(page, "ชื่อที่แสดง")).toHaveValue("พิมพ์ไว้");

  for (const path of ["/account", "/demo-form"]) {
    await page.goto(path);
    await expect(heading(page, NAME_PAGE)).toBeVisible();
    await expect(page).toHaveURL(`/login/name?next=${encodeURIComponent(path)}`);
  }
  // At once, so that no delayed reload wipes what is being typed.
  const answer = await page.request.get("/account", { maxRedirects: 0 });
  expect(answer.headers().location).toContain("/login/name?next=%2Faccount");
  await page.goto("/account");
  await field(page, "ชื่อที่แสดง").fill("กำลังพิมพ์");
  await page.waitForTimeout(2500);
  await expect(field(page, "ชื่อที่แสดง")).toHaveValue("กำลังพิมพ์");
  await page.goto("/demo-form");
  await expect(heading(page, NAME_PAGE)).toBeVisible();

  // The login ends while the page is open: what was typed is back after logging in again.
  await field(page, "ชื่อที่แสดง").fill("ชื่อเล่น");
  const [account] = await made(who);
  await db.from("sessions").delete().eq("user_id", account.id).throwOnError();
  await save(page);
  await expect(heading(page, "เข้าสู่ระบบ")).toBeVisible();
  await use(page, "LINE", who);
  await expect(field(page, "ชื่อที่แสดง")).toHaveValue("ชื่อเล่น");
  await save(page);
  await expect(page).toHaveURL("/demo-form");
  // Done: the page does not come back.
  await page.goto("/login/name");
  await expect(page).toHaveURL("/");
});

test("a name typed on a slow connection is still there after reading the policy", async ({ page }) => {
  await page.goto("/login");
  await use(page, "LINE", outsider());
  await expect(heading(page, NAME_PAGE)).toBeVisible();
  const open = await holdScripts(page);
  await page.goto("/login/name", { waitUntil: "commit" });
  // Until the page can keep the name, nothing can be typed. Safari may show the loading page instead.
  const name = field(page, "ชื่อที่แสดง");
  await expect(page.getByText("กำลังโหลด").or(name).first()).toBeAttached();
  for (let i = 0; i < 10; i++) {
    expect(await page.locator("form input:enabled").count()).toBe(0);
    await page.waitForTimeout(100);
  }
  open();
  await name.fill("พิมพ์ตอนเน็ตช้า"); // waits until the field is on
  await page.getByRole("link", { name: "นโยบายความเป็นส่วนตัว" }).click();
  await expect(heading(page, "นโยบายความเป็นส่วนตัว")).toBeVisible();
  await page.goBack();
  await expect(name).toHaveValue("พิมพ์ตอนเน็ตช้า");
});

test("a first name that was kept is never shown to another person in the same tab", async ({ page }) => {
  // Once after reading the policy, once because login ended
  for (const leave of ["policy", "ended"]) {
    const [who, other] = [outsider(), outsider({ name: "Someone Else" })];
    await page.goto("/login?next=/account");
    await use(page, "LINE", who);
    await field(page, "ชื่อที่แสดง").fill("ชื่อของคนแรก");
    if (leave === "policy") {
      await page.getByRole("link", { name: "นโยบายความเป็นส่วนตัว" }).click();
      await expect(heading(page, "นโยบายความเป็นส่วนตัว")).toBeVisible();
      await page.context().clearCookies();
      await page.goto("/login?next=/account");
    } else {
      await page.context().clearCookies();
      await save(page);
    }
    await expect(heading(page, "เข้าสู่ระบบ")).toBeVisible();
    await use(page, "LINE", other);
    await expect(heading(page, NAME_PAGE)).toBeVisible();
    await expect.poll(() => page.evaluate(() => sessionStorage.length)).toBe(0);
    await expect(field(page, "ชื่อที่แสดง")).toHaveValue("Someone Else");
    await page.context().clearCookies();
  }
});

test("a name chosen in another browser counts here too", async ({ page, browser }) => {
  test.slow(); // five browsers, and a wait in each to see that the page stays
  const who = outsider();
  // Both browsers stop at the name page. Then only the other one chooses a name.
  const other = await otherBrowser(browser);
  for (const each of [page, other]) {
    await each.goto("/login?next=/account");
    await use(each, "LINE", who);
    await expect(heading(each, NAME_PAGE)).toBeVisible();
  }
  const stale = await page.context().storageState();
  await field(other, "ชื่อที่แสดง").fill("ตั้งที่อื่น");
  await save(other);
  await expect(other).toHaveURL("/account", { timeout: 15_000 });
  await other.context().close();

  const arrives = async (at: Page) => {
    await expect(at.getByText("ตั้งที่อื่น")).toBeVisible({ timeout: 15_000 });
    await expect(at).toHaveURL("/account");
    // It stays. The menu may fetch this page ahead a few times, but nothing keeps loading it.
    let loads = 0;
    at.on("request", (request) => void (new URL(request.url()).pathname === "/account" && loads++));
    await at.waitForTimeout(1500);
    expect(loads).toBeLessThan(5);
  };
  // By address, by reloading the name page and by an old login link, each in a browser that still expects no name
  for (const address of ["/account", "/login/name?next=%2Faccount", "/login?next=/account"]) {
    const late = await (await browser.newContext({ storageState: stale, ignoreHTTPSErrors: true })).newPage();
    await late.goto(address);
    await arrives(late);
    await late.context().close();
  }
  // Through the menu, like people do, and then logging out
  await page.goto("/courts");
  await menu(page).getByRole("link", { name: "บัญชี", exact: true }).click();
  await arrives(page);
  await page.getByRole("button", { name: "ออกจากระบบ" }).click();
  await expect(page).not.toHaveURL("/account", { timeout: 15_000 });
  await page.goto("/account");
  await expect(heading(page, "เข้าสู่ระบบ")).toBeVisible();
});

for (const name of ALL) {
  test(`${name}: an account can change its name and be deleted, and the next login starts over`, async ({ page, browser }) => {
    const who = outsider();
    await page.goto("/login?next=/account");
    await use(page, name, who);
    await save(page);
    await expect(page).toHaveURL("/account");
    await page.getByRole("link", { name: "แก้ชื่อที่แสดง" }).click();
    await field(page, "ชื่อที่แสดง").fill("ชื่อใหม่");
    await page.getByRole("button", { name: "บันทึก", exact: true }).click();
    await expect(page).toHaveURL("/account");
    await expect(page.locator(".who strong")).toHaveText("ชื่อใหม่");
    const other = await otherBrowser(browser);
    await other.goto("/login?next=/account");
    await use(other, name, who);
    await expect(other.locator(".who strong")).toHaveText("ชื่อใหม่");

    const [{ id }] = await made(who);
    await page.getByRole("link", { name: "ลบบัญชี" }).click();
    await field(page, 'พิมพ์ "ลบบัญชี" เพื่อยืนยัน').fill("ลบบัญชี");
    await page.getByRole("button", { name: "ลบบัญชีของฉัน" }).click();
    await expect(page).toHaveURL("/");
    expect(await made(who)).toEqual([]);
    expect((await db.from("profiles").select("id").eq("id", id).throwOnError()).data).toEqual([]);
    expect((await db.from("sessions").select("user_id").eq("user_id", id).throwOnError()).data).toEqual([]);
    await other.goto("/account");
    await expect(heading(other, "เข้าสู่ระบบ")).toBeVisible();
    await other.context().close();

    // The same person again: a new account, which asks for a name.
    await page.goto("/login?next=/account");
    await use(page, name, who);
    await expect(heading(page, NAME_PAGE)).toBeVisible();
    await expect(field(page, "ชื่อที่แสดง")).toHaveValue("Mind Demo");
    expect((await made(who))[0].id).not.toBe(id);
  });
}

test("what was typed to sign up is gone after a login with LINE", async ({ page }) => {
  const who = person();
  await signUp(page, who);
  await page.goto("/signup");
  await expect(field(page, "Username")).toHaveValue(who.username);
  await page.goto("/login");
  await use(page, "LINE", outsider());
  await save(page);
  await expect(page).toHaveURL("/");
  await page.goto("/signup");
  await expect(page.getByRole("button", { name: "สมัคร", exact: true })).toBeEnabled();
  await expect(field(page, "Username")).toHaveValue("");
  expect(await page.evaluate(() => JSON.stringify({ ...sessionStorage }))).not.toContain(who.email);
});

test("inside the LINE app only the LINE button works", async ({ browser }) => {
  const context = await browser.newContext({ userAgent: LINE_APP, ignoreHTTPSErrors: true });
  const page = await context.newPage();
  for (const path of ["/", "/courts", "/courts/1"]) {
    await page.goto(path);
    await expect(page).toHaveURL(path);
  }
  await page.goto("/login?next=/account");
  await expect(way(page, "Google")).toHaveCount(0);
  await expect(page.getByRole("link", { name: /Facebook/ })).toHaveCount(0);
  await expect(page.getByText(IN_LINE)).toBeVisible();
  for (const hidden of ["google", "facebook"]) {
    await page.goto(`/login/with/${hidden}`); // the address still exists
    await expect(page.locator(".note")).toHaveText(FAILED);
  }
  await page.goto("/login?next=/account");
  await use(page, "LINE", outsider());
  await save(page);
  await expect(page).toHaveURL("/account");
  await context.close();

  const normal = await otherBrowser(browser);
  await normal.goto("/login");
  await expect(way(normal, "Google")).toBeVisible();
  await expect(way(normal, "Facebook")).toBeVisible();
  await expect(normal.getByText(IN_LINE)).toHaveCount(0);
  await normal.context().close();
});

test("a link made by someone else logs nobody in, and never leads to another site", async ({ page, browser }) => {
  // A good code that belongs to another browser, which stops just before using it
  const other = await otherBrowser(browser);
  await other.goto("/login/with/line");
  const asked = new URL(other.url()).searchParams;
  const answer = new URLSearchParams({ to: asked.get("redirect_uri")!, state: asked.get("state")!, sub: randomUUID(), do: "yes" });
  let stolen = new URL(`/answer?${answer}`, other.url()).href;
  for (let step = 0; step < 2; step++) {
    stolen = (await other.context().request.get(stolen, { maxRedirects: 0 })).headers().location;
  }
  expect(stolen).toContain("/login/back?code=");
  await other.context().close();
  for (const address of [stolen, "/login/back", "/login/back?code=x", "/login/back?error=server_error&next=https://example.com"]) {
    await page.goto(address);
    await expect(page, address).toHaveURL("/login?failed=1");
  }
  expect((await page.context().cookies()).some((cookie) => cookie.name === "bos_session")).toBe(false);

  await page.goto(`/login/with/line?next=${encodeURIComponent("https://example.com")}`);
  await page.getByLabel("Account").fill(randomUUID());
  await page.getByRole("button", { name: "Allow" }).click();
  await save(page);
  await expect(page).toHaveURL("/");
  await page.goto("/login/with/made-up");
  await expect(page).toHaveURL("/"); // refused, and this person is already logged in
});

test("Facebook never brings an email, so it stays apart from a username account with the same one", async ({ page }) => {
  const first = await member();
  const who = outsider({ name: "คนเดียวกัน", email: first.email });
  await page.goto("/login?next=/account");
  await use(page, "Facebook", who);
  await save(page);
  await expect(page.getByText("คนเดียวกัน")).toBeVisible();
  const [account] = await made(who);
  expect(account.id).not.toBe(first.id);
  expect(JSON.stringify(account)).not.toContain(first.email);
  expect(Object.keys(account.user_metadata).filter((key) => /email$|picture|avatar/.test(key))).toEqual([]);
});

let stopApp = (): unknown => undefined;
test.afterEach(() => {
  stopApp();
  stopApp = () => undefined;
});
test("Facebook that does not answer well logs nobody in and makes no account", async ({ page }) => {
  test.slow(); // one of them never answers
  const failed = async () => {
    await expect(page.locator(".note")).toHaveText(FAILED, { timeout: 15_000 });
    expect((await page.context().cookies()).some((cookie) => cookie.name === "bos_session")).toBe(false);
  };
  for (const sub of ["no-id", "silent"]) {
    await page.goto("/login");
    await use(page, "Facebook", outsider({ sub }));
    await failed();
    expect(await made({ sub })).toEqual([]);
  }
  // A key that Facebook gave to another app
  const who = outsider();
  await page.goto("/login");
  await way(page, "Facebook").click();
  await page.locator("[name=app]").evaluate((input: HTMLInputElement) => (input.value = "Facebook of another app"));
  await page.getByLabel("Account").fill(who.sub);
  await page.getByRole("button", { name: "Allow" }).click();
  await failed();
  expect(await made(who)).toEqual([]);
});

test("the address that Supabase asks about people from Facebook only answers a good key of our own app", async () => {
  const app = await startApp({});
  stopApp = app.stop;
  const ask = (authorization?: string) => fetch(`${app.url}/login/facebook/person`, { headers: authorization ? { authorization } : {} });
  const key = (extra: object) => Buffer.from(JSON.stringify({ id: "person-9", name: "Secret Name", email: "secret@example.com", app: "Facebook", ...extra })).toString("base64url");
  const keys = { good: key({}), expired: key({ expired: true }), other: key({ app: "Facebook of another app" }), silent: key({ id: "silent" }), wrong: "made-up-key" };

  const good = await ask(`Bearer ${keys.good}`);
  expect(good.status).toBe(200);
  expect(await good.json()).toEqual({ sub: "person-9", name: "Secret Name" });
  expect(good.headers.get("cache-control")).toBe("no-store");
  for (const none of [undefined, "Basic eDp5", "Bearer", "Bearer a b"]) expect((await ask(none)).status, none).toBe(401);
  for (const bad of [keys.expired, keys.other, keys.silent, keys.wrong]) {
    const answer = await ask(`Bearer ${bad}`);
    expect(answer.status).toBe(502);
    expect(await answer.text()).toBe("");
  }
  expect(app.log()).toContain("Login with Facebook refused");
  for (const secret of [...Object.values(keys), "Secret Name", "person-9", "pretend"]) expect(app.log()).not.toContain(secret);
});

test("without the settings of the Facebook app nobody gets in, also when Facebook cannot be reached", async () => {
  for (const [name, value] of [["FACEBOOK_APP_ID", ""], ["FACEBOOK_APP_SECRET", ""], ["FACEBOOK_GRAPH_URL", "http://127.0.0.1:9"]]) {
    const app = await startApp({ [name]: value });
    stopApp = app.stop;
    const key = Buffer.from(JSON.stringify({ id: "person-9", app: "Facebook" })).toString("base64url");
    const answer = await fetch(`${app.url}/login/facebook/person`, { headers: { authorization: `Bearer ${key}` } });
    expect(answer.status).toBe(502);
    expect(await answer.text()).toBe("");
    expect(app.log()).not.toContain(key);
    app.stop();
  }
});

test("while Facebook is not ready its button is hidden and every other way works", async ({ browser }) => {
  const app = await startApp({ LOGIN_WITH: "line,google" });
  stopApp = app.stop;
  const context = await browser.newContext({ baseURL: app.url, ignoreHTTPSErrors: true });
  const page = await context.newPage();
  for (const name of ["LINE", "Google"] as const) {
    await page.goto("/login?next=/account");
    await expect(page.getByRole("link", { name: /Facebook/ })).toHaveCount(0);
    await use(page, name, outsider());
    await save(page);
    await expect(page).toHaveURL("/account");
    await context.clearCookies();
  }
  await page.goto("/login/with/facebook");
  await expect(page.locator(".note")).toHaveText(FAILED);
  expect((await page.request.get("/login/facebook/person", { headers: { authorization: "Bearer x" } })).status()).toBe(404);
  const who = await member();
  await logIn(page, who.username, who.password);
  await expect(page).toHaveURL("/");
  await context.close();
});

test("while sign up is closed there are no buttons for LINE, Google or Facebook", async ({ page }) => {
  await page.goto(`${BROKEN}/login`);
  await expect(heading(page, "เข้าสู่ระบบ")).toBeVisible();
  await expect(page.getByText(SEPARATE)).toBeVisible();
  await expect(page.locator(".ways")).toHaveCount(0);
  await page.goto(`${BROKEN}/login/with/line`);
  await expect(page.locator(".note")).toHaveText(FAILED);
});

test("login and the name page fit every size", async ({ page }) => {
  await page.goto("/login");
  const check = async (at: string) => {
    for (const width of [360, 768, 1023, 1024, 1280]) {
      await page.setViewportSize({ width, height: 740 });
      expect(await pageWidth(page), `${at} at ${width}`).toBeLessThanOrEqual(width);
      expect(await tooSmall(page), `${at} at ${width}`).toEqual([]);
    }
  };
  await check("login");
  await use(page, "Google", outsider({ name: "W".repeat(200) }));
  await expect(heading(page, NAME_PAGE)).toBeVisible();
  await check("name");
});
