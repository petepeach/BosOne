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
  (await db.from("groups").select("*, periods:group_periods(starts, ends, capacity, people:group_people(user_id))").eq("organizer_id", who.id).throwOnError()).data!;
/** As when the request arrives and the answer is lost on the way back. */
const loseAnswer = (page: Page) =>
  page.route("**/groups/new", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    await route.fetch();
    await route.abort();
  }, { times: 1 });
const failed = (page: Page) => expect(page.getByRole("alert").filter({ hasText: "สร้างก๊วนไม่สำเร็จ ลองอีกครั้ง" })).toBeVisible();
async function logIn(page: Page, who: Member) {
  await page.getByLabel("Username").fill(who.username);
  await page.getByLabel("รหัสผ่าน", { exact: true }).fill(who.password);
  await page.getByRole("button", { name: "เข้าสู่ระบบ" }).click();
  await expect(page).toHaveURL("/groups/new");
}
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
  const usable = page.locator("form").locator("input:enabled, select:enabled, button:enabled");
  if (browserName === "webkit") {
    // Safari chooses itself when to show the form: it may keep the loading page until the scripts are there.
    // Either is fine, as long as nothing in the form can be used.
    await expect(page.getByText("กำลังโหลด").or(button).first()).toBeAttached();
    for (let i = 0; i < 10; i++) {
      expect(await usable.count()).toBe(0);
      await page.waitForTimeout(100);
    }
  } else {
    await expect(button).toBeDisabled();
    await expect(page.getByLabel("ชื่อก๊วน")).toBeDisabled();
  }
  open();
  await expect(button).toBeEnabled();
  expect(await usable.count()).toBeGreaterThan(5);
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
  await page.getByRole("tab", { name: "20:00–22:00" }).click();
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
  // A court without opening hours, so only the clock can refuse
  const { id } = (await db.from("courts").select("id").is("opening_hours", null).eq("is_hidden", false).limit(1).single().throwOnError()).data!;
  await court(page).selectOption(String(id));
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
  await loseAnswer(page);
  await send(page);
  await failed(page);
  await expect(page.getByLabel("ชื่อก๊วน")).toHaveValue("ก๊วนทดสอบ");
  await send(page);
  await made(page);
  expect(await groupsOf(me)).toHaveLength(1);
});

test("AC-GS-001-5: changing the form after a lost answer makes one group, as in the form", async ({ page }) => {
  const me = await member();
  await enter(page, me);
  await page.goto("/groups/new");
  await fill(page);
  await loseAnswer(page);
  await send(page);
  await failed(page);
  expect(await groupsOf(me)).toMatchObject([{ name: "ก๊วนทดสอบ", periods: [{ capacity: 20 }] }]);
  await page.getByLabel("ชื่อก๊วน").fill("ชื่อใหม่");
  await page.getByLabel("รับได้กี่คน").fill("30");
  await send(page);
  await made(page);
  await expect(page.getByText("1 จาก 30 คน")).toBeVisible();
  const groups = await groupsOf(me);
  expect(groups).toHaveLength(1);
  expect(groups[0]).toMatchObject({ name: "ชื่อใหม่", periods: [{ capacity: 30, people: [{ user_id: me.id }] }] });
});

test("AC-GS-003-7: a period ends when the court closes at the latest, also at 24:00", async ({ page }) => {
  const me = await member();
  await enter(page, me);
  const courts = (await db.from("courts").select("id, opening_hours").eq("is_hidden", false).throwOnError()).data!;
  const closing = (hours: string) => String(courts.find((c) => c.opening_hours === hours)!.id);
  await page.goto("/groups/new");
  await fill(page);
  await court(page).selectOption(closing("10:00–22:00"));
  await page.getByLabel("เวลาจบ").selectOption("22:30");
  await send(page);
  await expect(page.getByText("สนามปิด 22:00 น. เลือกเวลาจบไม่เกินเวลานี้")).toBeVisible();
  await expect(page.getByLabel("เวลาจบ")).toBeFocused();
  expect(await groupsOf(me)).toHaveLength(0);
  await court(page).selectOption(closing("08:00–24:00"));
  await page.getByLabel("เวลาจบ").selectOption("24:00");
  await send(page);
  await made(page);
  await expect(page.locator(".group-page").getByText("19:00–24:00 น.")).toBeVisible();
  expect((await groupsOf(me))[0].periods[0].ends).toBe("24:00:00");
});

test("AC-GS-003-10: the system refuses an end after closing that was sent past the screen", async ({ page }) => {
  const me = await member();
  await enter(page, me);
  const early = (await db.from("courts").select("id").eq("opening_hours", "10:00–22:00").eq("is_hidden", false).limit(1).single().throwOnError()).data!;
  await page.goto("/groups/new");
  await fill(page);
  await court(page).selectOption(String(early.id));
  let changed = false;
  await page.route("**/groups/new", async (route) => {
    const sent = route.request().postData();
    const late = sent?.replace('"end":"20:00"', '"end":"22:30"');
    changed ||= late !== sent;
    await route.continue({ postData: late });
  });
  await send(page);
  await expect(page.getByText("สนามปิด 22:00 น. เลือกเวลาจบไม่เกินเวลานี้")).toBeVisible();
  expect(changed).toBe(true);
  expect(await groupsOf(me)).toHaveLength(0);
});

test("AC-GS-003-12: a start before the court opens is refused on the screen and by the system", async ({ page }) => {
  const me = await member();
  await enter(page, me);
  const { id } = (await db.from("courts").select("id").eq("opening_hours", "10:00–22:00").eq("is_hidden", false).limit(1).single().throwOnError()).data!;
  await page.goto("/groups/new");
  await fill(page);
  await court(page).selectOption(String(id));
  const start = page.getByLabel("เวลาเริ่ม");
  const notOpen = page.getByText("สนามเปิด 10:00 น. เลือกเวลาเริ่มตั้งแต่เวลานี้");
  await start.selectOption("09:30");
  await send(page);
  await expect(notOpen).toBeVisible();
  await expect(start).toBeFocused();
  await start.selectOption("10:00");
  await expect(notOpen).toHaveCount(0);
  // The screen is right now, but 09:30 is sent
  let changed = false;
  await page.route("**/groups/new", async (route) => {
    const sent = route.request().postData();
    const wrong = sent?.replace('"start":"10:00"', '"start":"09:30"');
    changed ||= wrong !== sent;
    await route.continue({ postData: wrong });
  });
  await send(page);
  await expect(notOpen).toBeVisible();
  expect(changed).toBe(true);
  expect(await groupsOf(me)).toHaveLength(0);
  await page.unroute("**/groups/new");
  await send(page);
  await made(page);
  expect((await groupsOf(me))[0].periods[0].starts).toBe("10:00:00");
});

test("AC-GS-003-11: a day on which the court is closed is refused on the screen and by the system", async ({ page }) => {
  const me = await member();
  await enter(page, me);
  const { id } = (await db.from("courts").select("id").eq("opening_hours", "อ.-อา. 09:00–24:00").single().throwOnError()).data!;
  await page.goto("/groups/new");
  await fill(page);
  await court(page).selectOption(String(id));
  const day = page.getByLabel("วันที่");
  const closed = page.getByText("สนามปิดในวันที่เลือก เลือกวันอื่น");
  const saturday = await day.inputValue();
  const monday = new Date(Date.parse(saturday) + 2 * 86400_000).toISOString().slice(0, 10);
  await day.selectOption(monday);
  await send(page);
  await expect(closed).toBeVisible();
  await expect(day).toBeFocused();
  await day.selectOption(saturday);
  await expect(closed).toHaveCount(0);
  // The screen is right now, but Monday is sent
  let changed = false;
  await page.route("**/groups/new", async (route) => {
    const sent = route.request().postData();
    const wrong = sent?.replace(saturday, monday);
    changed ||= wrong !== sent;
    await route.continue({ postData: wrong });
  });
  await send(page);
  await expect(closed).toBeVisible();
  expect(changed).toBe(true);
  expect(await groupsOf(me)).toHaveLength(0);
  await page.unroute("**/groups/new");
  await send(page);
  await made(page);
  expect((await groupsOf(me))[0].play_date).toBe(saturday);
});

test("another person who logs in in the same tab gets an empty form", async ({ page }) => {
  const me = await member();
  await enter(page, me);
  await page.goto("/groups/new");
  await fill(page);
  await page.getByLabel("ช่องทางติดต่อ").fill("LINE: secret-contact");
  await page.context().clearCookies();
  await send(page);
  await expect(page.getByText("เข้าสู่ระบบเพื่อสร้างก๊วน")).toBeVisible();
  await logIn(page, await member());
  await expect(page.getByLabel("ชื่อก๊วน")).toBeEnabled();
  await expect(page.getByLabel("ชื่อก๊วน")).toHaveValue("");
  await expect(page.getByLabel("ช่องทางติดต่อ")).toHaveValue("");
  expect(await page.evaluate(() => JSON.stringify(sessionStorage))).not.toContain("secret-contact");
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
  await logIn(page, me);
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
