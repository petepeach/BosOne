import { createHash, randomBytes, randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { expect, test, type Page } from "@playwright/test";
import { pageWidth, tooSmall } from "./helpers";
import { db, member } from "./people";

type Member = Awaited<ReturnType<typeof member>>;
/** Logs in without the login page. */
async function enter(page: Page, who: Member) {
  const secret = randomBytes(32).toString("base64url");
  await db.from("sessions").insert({
    token_hash: createHash("sha256").update(secret).digest("hex"), user_id: who.id, expires_at: new Date(Date.now() + 3600_000).toISOString(),
  }).throwOnError();
  await page.context().addCookies([{ name: "bos_session", value: secret, url: test.info().project.use.baseURL! }]);
}
const box = (page: Page, n: number) => page.getByRole("group", { name: `ช่วงที่ ${n}` });
const court = (page: Page) => page.getByLabel("สนาม", { exact: true });
const send = (page: Page) => page.getByRole("button", { name: "สร้างก๊วน" }).click();
const made = (page: Page) => expect(page.getByText("สร้างก๊วนแล้ว")).toBeVisible();
const groupsOf = async (who: Member) =>
  (await db.from("groups").select("*, periods:group_periods(starts, people:group_people(user_id))").eq("organizer_id", who.id).throwOnError()).data!;
async function fill(page: Page) {
  await page.getByLabel("ชื่อก๊วน").fill("ก๊วนทดสอบ");
  await court(page).selectOption({ index: 1 });
  await page.getByLabel("จำนวนคอร์ท").fill("3");
  await page.getByLabel("รับได้กี่คน").fill("20");
}

test("AC-GS-002-1: a guest who opens the form goes to login, which knows where to go back", async ({ page, request }) => {
  // Before the page starts, so no second reload empties the login form.
  for (const path of ["/groups/new", `/groups/${randomUUID()}/manage`]) {
    expect((await request.get(path, { maxRedirects: 0 })).status(), path).toBe(307);
  }
  await page.goto("/groups/new?court=3");
  await expect(page).toHaveURL(`/login?for=create&next=${encodeURIComponent("/groups/new?court=3")}`);
  await expect(page.getByLabel("ชื่อก๊วน")).toHaveCount(0);
});

test("a guest cannot open the page of the organizer", async ({ page }) => {
  await page.goto(`/groups/${randomUUID()}/manage`);
  await expect(page).toHaveURL(/\/login\?next=/);
});

test("AC-GS-002-2 and 005-2: a guest cannot create or read a group straight from the database", async () => {
  const guest = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false } });
  const made = await guest.rpc("create_group", {
    p_organizer: randomUUID(), p_request: randomUUID(), p_name: "x", p_court: 1, p_date: "2099-01-01",
    p_skill: null, p_fee: null, p_contact: null, p_periods: [{ start: "19:00", end: "20:00", courts: 1, capacity: 2 }],
  });
  expect(made.error?.code).toBe("42501");
  for (const table of ["groups", "group_periods", "group_people"]) {
    expect((await guest.from(table).select("*")).error?.code, table).toBe("42501");
  }
});

test("the form is off until the page is ready, so nothing typed is lost or shown in the address", async ({ page, browserName }) => {
  await enter(page, await member());
  // As on a very slow connection: the page is there, its scripts are not.
  let open = () => {};
  const wait = new Promise<void>((done) => (open = done));
  await page.route(/\.js(\?|$)/, async (route) => {
    await wait;
    await route.continue();
  });
  await page.goto("/groups/new", { waitUntil: "commit" });
  const button = page.getByRole("button", { name: "สร้างก๊วน" });
  if (browserName === "webkit") {
    // Safari keeps the loading page until the scripts are there, so there is no form to use too early.
    await expect(page.getByText("กำลังโหลด")).toBeVisible();
    await expect(button).toHaveCount(0);
  } else {
    await expect(button).toBeDisabled();
    await expect(page.getByLabel("ชื่อก๊วน")).toBeDisabled();
  }
  open();
  await expect(button).toBeEnabled();
  await fill(page);
  await send(page);
  await made(page);
});

test("AC-GS-001-1, 024-1 and 005-2: two periods, and nobody else sees the page", async ({ page }) => {
  const me = await member();
  await enter(page, me);
  await page.goto("/groups/new");
  await fill(page);
  await page.getByRole("button", { name: "เพิ่มช่วงเวลา" }).click();
  await expect(box(page, 2).getByLabel("เวลาเริ่ม")).toHaveValue("20:00");
  await box(page, 2).getByLabel("เวลาจบ").selectOption("22:00");
  await box(page, 2).getByLabel("จำนวนคอร์ท").fill("7");
  await box(page, 2).getByLabel("รับได้กี่คน").fill("40");
  await page.getByLabel("ระดับฝีมือ").selectOption("กลาง");
  await page.getByLabel("ค่าใช้จ่ายต่อคน (บาท)").fill("150");
  await page.getByLabel("ช่องทางติดต่อ").fill("LINE: secret-contact");
  await expect(page.getByText("รวมทุกช่วง 60 จาก 100 ที่")).toBeVisible();
  await send(page);
  await made(page);
  await expect(page.getByText("1 จาก 20 คน")).toBeVisible();
  await expect(page.getByText("1 จาก 40 คน")).toBeVisible();
  const [g] = await groupsOf(me);
  expect(g).toMatchObject({ skill_level: "กลาง", fee: 150, contact: "LINE: secret-contact" });
  expect(g.periods.map((p: { people: object[] }) => p.people)).toEqual([[{ user_id: me.id }], [{ user_id: me.id }]]);
  await enter(page, await member());
  await page.goto(`/groups/${g.id}/manage`);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("เฉพาะคนจัดก๊วน");
  const html = await page.content();
  expect(html).not.toContain("ก๊วนทดสอบ");
  expect(html).not.toContain("secret-contact");
  await page.goto("/groups/nope/manage");
  await expect(page.getByRole("heading", { level: 1, name: "ไม่พบหน้านี้" })).toBeVisible();
});

test("AC-GS-003-1: an empty form shows the first wrong field and keeps the rest", async ({ page }) => {
  const me = await member();
  await enter(page, me);
  await page.goto("/groups/new");
  await page.getByLabel("ช่องทางติดต่อ").fill("keep me");
  await send(page);
  await expect(page.getByText("ใส่ชื่อก๊วน")).toBeVisible();
  await expect(page.getByLabel("ชื่อก๊วน")).toBeFocused();
  await expect(page.getByLabel("ชื่อก๊วน")).toBeInViewport();
  await expect(page.getByLabel("ช่องทางติดต่อ")).toHaveValue("keep me");
  expect(await groupsOf(me)).toHaveLength(0);
});

test("AC-GS-003-3: a start that has passed", async ({ page }) => {
  const me = await member();
  await enter(page, me);
  await page.goto("/groups/new");
  await fill(page);
  await page.getByLabel("วันที่").selectOption({ index: 0 });
  await page.getByLabel("เวลาเริ่ม").selectOption("00:00");
  await send(page);
  await expect(page.getByText("เวลาเริ่มต้องยังไม่ผ่านไป")).toBeVisible();
  expect(await groupsOf(me)).toHaveLength(0);
});

test("AC-GS-001-5: a lost answer gives a message, keeps the form, and makes one group", async ({ page }) => {
  const me = await member();
  await enter(page, me);
  await page.goto("/groups/new");
  await fill(page);
  // the request arrives, the answer is lost
  await page.route("**/groups/new", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    await route.fetch();
    await route.abort();
  }, { times: 1 });
  await send(page);
  await expect(page.getByRole("alert").filter({ hasText: "สร้างก๊วนไม่สำเร็จ ลองอีกครั้ง" })).toBeVisible();
  await expect(page.getByLabel("ชื่อก๊วน")).toHaveValue("ก๊วนทดสอบ");
  await send(page);
  await made(page);
  expect(await groupsOf(me)).toHaveLength(1);
});

test("AC-GS-002-1 and 2: login ends in the middle, nothing is made, and the form comes back", async ({ page }) => {
  const me = await member();
  await enter(page, me);
  await page.goto("/groups/new");
  await fill(page);
  await page.context().clearCookies();
  await send(page);
  await expect(page.getByText("เข้าสู่ระบบเพื่อสร้างก๊วน")).toBeVisible();
  expect(await groupsOf(me)).toHaveLength(0);
  await page.getByLabel("Username").fill(me.username);
  await page.getByLabel("รหัสผ่าน", { exact: true }).fill(me.password);
  await page.getByRole("button", { name: "เข้าสู่ระบบ" }).click();
  await expect(page).toHaveURL("/groups/new");
  await expect(page.getByLabel("ชื่อก๊วน")).toHaveValue("ก๊วนทดสอบ");
  await send(page);
  await made(page);
  await page.goBack();
  await page.goto("/groups/new");
  await expect(page.getByLabel("ชื่อก๊วน")).toHaveValue("");
});

test("AC-GS-001-2 and 3: the link chooses a court, and hidden courts are not listed", async ({ page }) => {
  const me = await member();
  await enter(page, me);
  const rows = (await db.from("courts").select("id, name, is_hidden")).data!;
  const shown = rows.find((c) => !c.is_hidden)!, hidden = rows.find((c) => c.is_hidden)!;
  await page.goto(`/groups/new?court=${shown.id}`);
  await expect(court(page)).toHaveValue(String(shown.id));
  await page.goto(`/groups/new?court=${hidden.id}`);
  await expect(court(page)).toHaveValue("");
  expect(await page.content()).not.toContain(hidden.name);
});

test("AC-CS-018: long names and errors fit every width", async ({ page }, info) => {
  const me = await member();
  await enter(page, me);
  await page.goto("/groups/new");
  await page.waitForLoadState("networkidle");
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${info.project.name}-one.png`, fullPage: true });
  await page.getByRole("button", { name: "เพิ่มช่วงเวลา" }).click();
  await page.getByLabel("ชื่อก๊วน").fill("ก".repeat(61));
  await court(page).selectOption({ label: (await page.locator("option", { hasText: "ชื่อยาวมาก" }).textContent())! });
  await box(page, 2).getByLabel("เวลาเริ่ม").selectOption("19:30");
  await box(page, 1).getByLabel("รับได้กี่คน").fill("60");
  await box(page, 2).getByLabel("รับได้กี่คน").fill("60");
  await send(page);
  await expect(page.getByText("ตอนนี้ 120 ที่")).toBeVisible();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${info.project.name}-errors.png`, fullPage: true });
  for (const width of [360, 768, 1023, 1024, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    expect(await pageWidth(page), `${width}`).toBeLessThanOrEqual(width);
    expect(await tooSmall(page)).toEqual([]);
    const cut = await page.locator(".group-form *").evaluateAll((all) =>
      all.filter((e) => e.getBoundingClientRect().right > document.documentElement.clientWidth + 1).map((e) => e.className),
    );
    expect(cut).toEqual([]);
  }
});

test("AC-CS-018-5: every field and button is reached with the keyboard", async ({ page }, info) => {
  test.skip(!info.project.name.includes("computer") || info.project.name.includes("safari"));
  const me = await member();
  await enter(page, me);
  await page.goto("/groups/new");
  await expect(page.getByLabel("ชื่อก๊วน")).toBeEnabled();
  await page.getByLabel("ชื่อก๊วน").focus();
  const seen: string[] = [];
  for (let i = 0; i < 13; i++) { seen.push(await page.evaluate(() => (document.activeElement as HTMLElement).id || document.activeElement!.textContent!.trim())); await page.keyboard.press("Tab"); }
  expect(seen.slice(0, 12)).toEqual(["name", "courtId", "date", "start-0", "end-0", "courts-0", "capacity-0", "เพิ่มช่วงเวลา", "skill", "fee", "contact", "สร้างก๊วน"]);
});
