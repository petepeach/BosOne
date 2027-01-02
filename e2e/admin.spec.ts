import { expect, test, type Page } from "@playwright/test";
import { formatThaiDate, thaiToday } from "../lib/thai-date";
import { controls, isComputer, menu, pageWidth, tooSmall } from "./helpers";
import { loadAgain, update } from "./old-page";
import { db, field, heading, invalid, logIn, member } from "./people";

const NO_ACCESS = "คุณไม่มีสิทธิ์เปิดหน้านี้";
const LONG = "ศูนย์ฝึกแบดมินตันชื่อยาวมาก".repeat(6);
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const link = (page: Page, name: string) => page.getByRole("link", { name, exact: true });
const rows = (page: Page) => page.locator(".admin-courts li");
const row = (page: Page, name: string) => rows(page).filter({ has: page.getByRole("heading", { name, exact: true }) });
const question = (page: Page) => page.getByRole("dialog");
const find = (name: string) => db.from("courts").select("*").eq("name", name).throwOnError().then(({ data }) => data!);

let admin: Awaited<ReturnType<typeof member>>;
let name: string;

test.beforeEach(async () => {
  admin = await member();
  await db.from("profiles").update({ is_admin: true }).eq("id", admin.id).throwOnError();
  name = `ทดสอบ ${admin.username}`;
});
// No test court stays visible. Courts are never deleted.
test.afterEach(async () => {
  const { data } = await db.from("courts").select("id").like("name", `%${admin.username}%`).throwOnError();
  for (const { id } of data!) await db.rpc("set_court_hidden", { p_admin: admin.id, p_id: id, p_hidden: true }).throwOnError();
});

/** Adds a court without the screen. */
const addCourt = async (extra: object = {}): Promise<number> =>
  (await db.rpc("save_court", {
    p_admin: admin.id, p_id: null, p_name: name, p_district: "พระนคร", p_address: "1 ถ.ทดสอบ", p_checked_on: thaiToday(),
    p_phone: null, p_opening_hours: null, p_price: null, p_latitude: null, p_longitude: null, p_same_name_ok: false, ...extra,
  }).throwOnError()).data;
async function open(page: Page, path = "/admin/courts") {
  await logIn(page, admin.username, admin.password);
  await expect(page).toHaveURL("/");
  await page.goto(path);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
}
async function chooseDate(page: Page, day: string) {
  const [y, m, d] = day.split("-").map(Number);
  await field(page, "วัน").selectOption(String(d));
  await field(page, "เดือน").selectOption(String(m));
  await field(page, "ปี พ.ศ.").selectOption(String(y));
}
async function fillNeeded(page: Page) {
  await field(page, "ชื่อสนาม").fill(name);
  await field(page, "เขต").selectOption("พระนคร");
  await field(page, "ที่อยู่").fill("1 ถ.ทดสอบ");
  await chooseDate(page, thaiToday());
}

test("AC-CS-011-1 to 3: Admin opens the list from the account page, sees every court and searches", async ({ page }) => {
  const id = await addCourt({ p_checked_on: "2001-02-03" });
  await open(page, "/account");
  await link(page, "ดูแลข้อมูลสนาม").click();
  await expect(heading(page, "ดูแลข้อมูลสนาม")).toBeVisible();
  await expect(menu(page).getByRole("link", { name: "บัญชี", exact: true })).toHaveAttribute("aria-current", "page");

  await expect(row(page, name)).toContainText("ตรวจ 3 ก.พ. 2544 · เขตพระนคร");
  await expect(row(page, name)).toContainText("แสดงอยู่");
  await expect(row(page, "สนามเก่าสมมติ")).toContainText("ซ่อนอยู่"); // from the made-up courts
  const { data } = await db.from("courts").select("checked_on").order("checked_on").throwOnError();
  const shown = await rows(page).locator("p").allTextContents();
  const dates = shown.map((text) => text.split(" · ")[0]);
  // Tests beside this one add newer courts, so compare the oldest ones
  expect(dates.slice(0, 5)).toEqual(data!.slice(0, 5).map((c) => `ตรวจ ${formatThaiDate(c.checked_on)}`));

  const search = field(page, "ค้นหาชื่อสนาม");
  await search.fill(admin.username.slice(3).toUpperCase());
  await expect(rows(page)).toHaveCount(1);
  await expect(page.getByRole("heading", { name: "พบ 1 สนาม" })).toBeVisible();
  await expect(link(page, `แก้ไข ${name}`)).toHaveAttribute("href", `/admin/courts/${id}`);
  await search.fill("ไม่มีสนามนี้แน่นอน");
  await expect(page.getByRole("heading", { name: "ไม่พบสนามชื่อนี้" })).toBeVisible();
  await expect(rows(page)).toHaveCount(0);
  await link(page, "กลับ").click();
  await expect(heading(page, "บัญชีของฉัน")).toBeVisible();
});

test("AC-CS-012-1 and 5: a court with only the needed fields is added, shown to everyone, then changed", async ({ page }) => {
  await open(page);
  await link(page, "เพิ่มสนาม").click();
  await expect(heading(page, "เพิ่มสนาม")).toBeVisible();
  await expect(field(page, "เขต").locator("option")).toHaveCount(51);
  await expect(field(page, "พิกัด")).toHaveAccessibleDescription('ถ้าเว้นไว้ สนามนี้จะไม่ขึ้นใน "ใกล้ฉัน"');
  await fillNeeded(page);
  await button(page, "บันทึก").click();
  await expect(page).toHaveURL("/admin/courts");
  await expect(row(page, name)).toContainText("แสดงอยู่");
  await expect(row(page, name)).toContainText(`ตรวจ ${formatThaiDate(thaiToday())}`);
  await page.goto("/courts?district=พระนคร");
  const card = page.locator(".court").filter({ hasText: name });
  await expect(card).toContainText("เวลาเปิด: ไม่มีข้อมูล");
  await expect(card).toContainText("ราคา: ไม่มีข้อมูล");

  await page.goto("/admin/courts");
  await link(page, `แก้ไข ${name}`).click();
  await expect(heading(page, "แก้สนาม")).toBeVisible();
  await expect(field(page, "ชื่อสนาม")).toHaveValue(name);
  await field(page, "เบอร์โทร").fill("+66 (0) 2 ๐๐๐ 0009");
  await field(page, "เวลาเปิด").fill("จันทร์-ศุกร์ 10.00-23.00 น., ส-อา 9:00-0:00");
  await field(page, "ราคา (บาทต่อชั่วโมง)").fill("180-220");
  await field(page, "พิกัด").fill("13.7300, 100.6300");
  await button(page, "บันทึก").click();
  await expect(page).toHaveURL("/admin/courts");
  expect(await find(name)).toMatchObject([{
    phone: "02-000-0009", opening_hours: "จ.-ศ. 10:00–23:00, ส.-อา. 09:00–24:00", price: "180–220", latitude: 13.73, longitude: 100.63,
  }]);

  // Opening it again shows what was kept, also through the menu and Back. Saving it unchanged is fine.
  await link(page, `แก้ไข ${name}`).click();
  await expect(field(page, "เบอร์โทร")).toHaveValue("02-000-0009");
  await expect(field(page, "พิกัด")).toHaveValue("13.73, 100.63");
  await button(page, "บันทึก").click();
  await expect(page).toHaveURL("/admin/courts");
  await page.goto("/courts?district=พระนคร");
  await expect(card).toContainText("เปิด จ.-ศ. 10:00–23:00, ส.-อา. 09:00–24:00 น.");

  // The page of this court shows the same, and its call button works with the kept number
  await card.getByRole("link").click();
  await expect(heading(page, name)).toBeVisible();
  await expect(page.locator("dl")).toContainText("จ.-ศ. 10:00–23:00, ส.-อา. 09:00–24:00 น.");
  await expect(page.locator("dl")).toContainText("180–220 บาทต่อชั่วโมง");
  await expect(link(page, "โทร")).toHaveAttribute("href", "tel:020000009");
});

test("AC-CS-012-2 and 3: wrong fields are named, nothing is saved and nothing typed is lost", async ({ page }) => {
  await open(page, "/admin/courts/new");
  await field(page, "ราคา (บาทต่อชั่วโมง)").fill("150");
  await button(page, "บันทึก").click();
  await invalid(page, "ชื่อสนาม", "ใส่ชื่อสนาม");
  await invalid(page, "เขต", "เลือกเขต");
  await invalid(page, "ที่อยู่", "ใส่ที่อยู่");
  await invalid(page, "วัน", "ใส่วันที่ตรวจข้อมูล");
  await expect(field(page, "ชื่อสนาม")).toBeFocused();
  await expect(field(page, "ราคา (บาทต่อชั่วโมง)")).toHaveValue("150");

  await fillNeeded(page);
  await field(page, "เบอร์โทร").fill("053-000-000");
  await field(page, "เวลาเปิด").fill("เปิดทุกวัน");
  await field(page, "พิกัด").fill("100.63, 13.73");
  const thisYear = thaiToday().slice(0, 4);
  const canChooseFuture = thaiToday() < `${thisYear}-12-31`; // the list of years ends with this year
  if (canChooseFuture) await chooseDate(page, `${thisYear}-12-31`);
  await button(page, "บันทึก").click();
  await invalid(page, "เบอร์โทร", "ใส่เบอร์เดียว");
  await invalid(page, "เวลาเปิด", "ใส่เวลาเช่น 09:00–23:00");
  await invalid(page, "พิกัด", "ใส่ 2 ตัวเลขจากแผนที่");
  if (canChooseFuture) await invalid(page, "วัน", "ใส่วันนี้หรือวันก่อนหน้า");
  await expect(field(page, "ชื่อสนาม")).toHaveValue(name);
  await expect(field(page, "เขต")).toHaveValue("พระนคร");
  await expect(field(page, "เวลาเปิด")).toHaveValue("เปิดทุกวัน");
  expect(await find(name)).toEqual([]);
});

const slot = (page: Page, number: number) => page.getByRole("group", { name: `ช่วงที่ ${number}`, exact: true });
const inSlot = (page: Page, number: number, label: string) => slot(page, number).getByLabel(label, { exact: true });
const PRICE = "ราคา (บาทต่อชั่วโมง)";

test("AC-CS-012-10: a price for each time is filled in, checked, shown to everyone and changed", async ({ page }) => {
  await open(page, "/admin/courts/new");
  await fillNeeded(page);
  await field(page, "แบบราคา").selectOption("หลายราคาตามช่วงเวลา");
  // The chosen words are there in full, in a box that is narrow on a phone
  const cut = await slot(page, 1).locator("select").evaluateAll((all) =>
    (all as HTMLSelectElement[]).filter((select) => {
      const pen = document.createElement("canvas").getContext("2d")!;
      const look = getComputedStyle(select);
      pen.font = `${look.fontWeight} ${look.fontSize} ${look.fontFamily}`;
      const room = select.clientWidth - parseFloat(look.paddingLeft) - parseFloat(look.paddingRight);
      return pen.measureText(select.selectedOptions[0].text).width > room;
    }).map((select) => select.selectedOptions[0].text),
  );
  expect(cut).toEqual([]);
  await button(page, "บันทึก").click();
  await expect(inSlot(page, 1, PRICE)).toHaveAccessibleDescription("ใส่ราคา");
  await expect(inSlot(page, 2, "เวลา")).toHaveAccessibleDescription("เลือกเวลา");
  await expect(inSlot(page, 1, PRICE)).toBeFocused();

  await inSlot(page, 1, PRICE).fill("180");
  await inSlot(page, 1, "เวลา").selectOption("17:00");
  await inSlot(page, 2, PRICE).fill("200-220");
  await inSlot(page, 2, "ช่วงเวลา").selectOption("หลัง");
  await inSlot(page, 2, "เวลา").selectOption("16:30");
  await button(page, "บันทึก").click();
  await expect(inSlot(page, 2, "เวลา")).toHaveAccessibleDescription("เวลานี้ทับกับช่วงที่ 1");
  expect(await find(name)).toEqual([]);

  await inSlot(page, 2, "เวลา").selectOption("17:00");
  await button(page, "เพิ่มช่วงเวลา").click();
  await expect(inSlot(page, 3, PRICE)).toBeFocused();
  await button(page, "ลบช่วงนี้ ช่วงที่ 3").click();
  await expect(slot(page, 3)).toHaveCount(0);
  await button(page, "บันทึก").click();
  await expect(page).toHaveURL("/admin/courts");
  expect(await find(name)).toMatchObject([{ price: "180 (ก่อน 17:00), 200–220 (หลัง 17:00)" }]);
  await page.goto("/courts?district=พระนคร");
  await expect(page.locator(".court").filter({ hasText: name }).locator(".court-price li")).toHaveText(["ก่อน 17:00 180", "หลัง 17:00 200–220"]);

  await page.goto("/admin/courts");
  await link(page, `แก้ไข ${name}`).click();
  await expect(inSlot(page, 2, PRICE)).toHaveValue("200–220");
  await inSlot(page, 2, "ราคานี้ใช้วัน").selectOption("เสาร์");
  await inSlot(page, 2, "ถึงวัน").selectOption("อาทิตย์");
  await inSlot(page, 2, "ช่วงเวลา").selectOption("ตั้งแต่เวลาเริ่มถึงเวลาจบ");
  await inSlot(page, 2, "เวลาจบ").selectOption("24:00");
  await button(page, "บันทึก").click();
  await expect(page).toHaveURL("/admin/courts");
  expect(await find(name)).toMatchObject([{ price: "180 (ก่อน 17:00), 200–220 (ส.-อา. 17:00–24:00)" }]);
});

test("AC-CS-012-11: a price in an old form still shows, and is not lost when the court is changed", async ({ page }) => {
  const old = "เริ่มต้น 180 บาท โทรถามช่วงเย็น";
  const id = await addCourt({ p_price: old });
  await open(page, `/admin/courts/${id}`);
  await expect(field(page, "แบบราคา")).toHaveAccessibleDescription(new RegExp(old));
  await field(page, "ที่อยู่").fill("2 ถ.ทดสอบ");
  await button(page, "บันทึก").click();
  await expect(page).toHaveURL("/admin/courts");
  expect(await find(name)).toMatchObject([{ address: "2 ถ.ทดสอบ", price: old }]);
  await page.goto(`/courts/${id}`);
  await expect(page.locator("dl")).toContainText(old);
  await page.goto(`/admin/courts/${id}`);
  await field(page, "แบบราคา").selectOption("ราคาเดียว");
  await field(page, PRICE).fill("ฟรี");
  await button(page, "บันทึก").click();
  await invalid(page, PRICE, "ใส่ตัวเลข เช่น 190");
  await field(page, PRICE).fill("190");
  await button(page, "บันทึก").click();
  await expect(page).toHaveURL("/admin/courts");
  expect(await find(name)).toMatchObject([{ price: "190" }]);
});

test("a price for each time comes back after login ended, and fits every size", async ({ page, context }) => {
  await open(page, "/admin/courts/new");
  await fillNeeded(page);
  await field(page, "แบบราคา").selectOption("หลายราคาตามช่วงเวลา");
  for (let more = 0; more < 4; more++) await button(page, "เพิ่มช่วงเวลา").click();
  await expect(button(page, "เพิ่มช่วงเวลา")).toHaveCount(0); // six at most
  await inSlot(page, 6, PRICE).fill("150–180");
  await inSlot(page, 6, "ราคานี้ใช้วัน").selectOption("ศุกร์");
  await inSlot(page, 6, "ช่วงเวลา").selectOption("ตั้งแต่เวลาเริ่มถึงเวลาจบ");
  await inSlot(page, 6, "เวลาเริ่ม").selectOption("09:00");
  for (const width of [360, 820, 1024, 1280]) {
    await page.setViewportSize({ width, height: 740 });
    expect(await pageWidth(page), `${width}`).toBeLessThanOrEqual(width);
    expect(await tooSmall(page), `${width}`).toEqual([]);
  }
  await context.clearCookies();
  await button(page, "บันทึก").click();
  await expect(heading(page, "เข้าสู่ระบบ")).toBeVisible();
  await field(page, "Username").fill(admin.username);
  await field(page, "รหัสผ่าน").fill(admin.password);
  await button(page, "เข้าสู่ระบบ").click();
  await expect(heading(page, "เพิ่มสนาม")).toBeVisible();
  await expect(inSlot(page, 6, PRICE)).toHaveValue("150–180");
  await expect(inSlot(page, 6, "ราคานี้ใช้วัน")).toHaveValue("4");
  await expect(inSlot(page, 6, "เวลาเริ่ม")).toHaveValue("09:00");
});

test("AC-CS-012-4: the same name in the same district is asked about first", async ({ page }) => {
  await addCourt();
  await open(page, "/admin/courts/new");
  await fillNeeded(page);
  await button(page, "บันทึก").click();
  await expect(question(page)).toHaveAccessibleName("มีสนามชื่อนี้ในเขตพระนครแล้ว บันทึกต่อไหม?");
  expect(await find(name)).toHaveLength(1);
  await button(page, "กลับไปแก้").click();
  await expect(question(page)).toHaveCount(0);
  await expect(field(page, "ชื่อสนาม")).toBeFocused();
  await expect(field(page, "ที่อยู่")).toHaveValue("1 ถ.ทดสอบ");

  await button(page, "บันทึก").click();
  await expect(question(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(question(page)).toHaveCount(0);
  expect(await find(name)).toHaveLength(1);
  await button(page, "บันทึก").click();
  await button(page, "บันทึกต่อ").click();
  await expect(page).toHaveURL("/admin/courts");
  await expect(row(page, name)).toHaveCount(2);
});

test("AC-CS-012-6: cancel goes back and changes nothing", async ({ page }) => {
  const id = await addCourt();
  await open(page, `/admin/courts/${id}`);
  await field(page, "ชื่อสนาม").fill("เปลี่ยนแล้ว");
  await link(page, "ยกเลิก").click();
  await expect(page).toHaveURL("/admin/courts");
  await expect(row(page, name)).toBeVisible();
  await link(page, `แก้ไข ${name}`).click();
  await expect(field(page, "ชื่อสนาม")).toHaveValue(name);
});

test("AC-CS-013-1 to 3: hiding asks first, and showing again does not", async ({ page }) => {
  const id = await addCourt();
  await open(page);
  const hide = button(page, `ซ่อน ${name}`);
  await hide.click();
  await expect(question(page)).toHaveAccessibleName(`ซ่อน${name}?`);
  await button(page, "ไม่ซ่อน").click();
  await expect(hide).toBeFocused();
  await expect(row(page, name)).toContainText("แสดงอยู่");
  expect((await find(name))[0].is_hidden).toBe(false);

  await hide.click();
  await button(page, "ซ่อนสนาม").click();
  await expect(row(page, name)).toContainText("ซ่อนอยู่");
  const everyone = await page.context().newPage();
  await everyone.goto("/courts?district=พระนคร");
  await expect(heading(everyone, "ค้นหาสนาม")).toBeVisible();
  await expect(everyone.getByText(name)).toHaveCount(0);
  await everyone.goto(`/courts/${id}`);
  await expect(heading(everyone, "ไม่พบหน้านี้")).toBeVisible();

  await button(page, `แสดงอีกครั้ง ${name}`).click();
  await expect(row(page, name)).toContainText("แสดงอยู่");
  await everyone.reload();
  await expect(heading(everyone, name)).toBeVisible();
  await everyone.goto("/courts?district=พระนคร");
  await expect(everyone.getByText(name)).toBeVisible();
});

test("AC-CS-014-1 and 4: a member cannot open the pages and has no button for them", async ({ page }) => {
  const id = await addCourt();
  const who = await member();
  await logIn(page, who.username, who.password);
  await expect(page).toHaveURL("/");
  for (const path of ["/admin/courts", "/admin/courts/new", `/admin/courts/${id}`, "/admin/courts/0"]) {
    await page.goto(path);
    await expect(heading(page, NO_ACCESS), path).toBeVisible();
    expect(await page.content()).not.toContain(name);
  }
  await link(page, "กลับหน้าแรก").click();
  await expect(page).toHaveURL("/");
  await page.goto("/account");
  await expect(heading(page, "บัญชีของฉัน")).toBeVisible();
  await expect(link(page, "ดูแลข้อมูลสนาม")).toHaveCount(0);
});

test("AC-CS-014-2: a guest logs in first, and then their rights are checked", async ({ page }) => {
  const who = await member();
  for (const [person, title] of [[admin, "เพิ่มสนาม"], [who, NO_ACCESS]] as const) {
    await page.context().clearCookies();
    await page.goto("/admin/courts/new");
    await expect(page).toHaveURL("/login?next=%2Fadmin%2Fcourts%2Fnew");
    await field(page, "Username").fill(person.username);
    await field(page, "รหัสผ่าน").fill(person.password);
    await button(page, "เข้าสู่ระบบ").click();
    await expect(heading(page, title)).toBeVisible();
  }
});

test("AC-CS-014-3: an open page stops working when the rights are gone, and the public API refuses", async ({ page, request }) => {
  const id = await addCourt();
  await open(page, `/admin/courts/${id}`);
  const list = await page.context().newPage();
  await list.goto("/admin/courts");
  await expect(row(list, name)).toBeVisible();
  await db.from("profiles").update({ is_admin: false }).eq("id", admin.id).throwOnError();
  await field(page, "ที่อยู่").fill("แก้โดยไม่มีสิทธิ์");
  await button(page, "บันทึก").click();
  await expect(heading(page, NO_ACCESS)).toBeVisible();
  await button(list, `ซ่อน ${name}`).click();
  await button(list, "ซ่อนสนาม").click();
  await expect(heading(list, NO_ACCESS)).toBeVisible();

  const headers = { apikey: process.env.SUPABASE_PUBLISHABLE_KEY! };
  const url = `${process.env.SUPABASE_URL}/rest/v1`;
  await db.from("profiles").update({ is_admin: true }).eq("id", admin.id).throwOnError();
  const data = { p_admin: admin.id, p_id: id, p_hidden: true };
  expect((await request.post(`${url}/rpc/set_court_hidden`, { headers, data })).ok()).toBe(false);
  expect((await request.patch(`${url}/courts?id=eq.${id}`, { headers, data: { address: "x" } })).ok()).toBe(false);
  expect(await find(name)).toMatchObject([{ address: "1 ถ.ทดสอบ", is_hidden: false }]);
});

test("login that ended brings the filled in form back, and a lost connection keeps it", async ({ page, context }) => {
  await open(page, "/admin/courts/new");
  await fillNeeded(page);
  await context.setOffline(true);
  await button(page, "บันทึก").click();
  await expect(page.getByText("บันทึกไม่สำเร็จ ลองอีกครั้ง")).toBeVisible();
  await context.setOffline(false);
  await expect(field(page, "ชื่อสนาม")).toHaveValue(name);

  await context.clearCookies();
  await button(page, "บันทึก").click();
  await expect(heading(page, "เข้าสู่ระบบ")).toBeVisible();
  await field(page, "Username").fill(admin.username);
  await field(page, "รหัสผ่าน").fill(admin.password);
  await button(page, "เข้าสู่ระบบ").click();
  await expect(heading(page, "เพิ่มสนาม")).toBeVisible();
  await expect(field(page, "เขต")).toHaveValue("พระนคร");
  await expect(field(page, "ปี พ.ศ.")).toHaveValue(thaiToday().slice(0, 4));
  expect(await find(name)).toEqual([]);
  await button(page, "บันทึก").click();
  await expect(page).toHaveURL("/admin/courts");
  expect(await find(name)).toHaveLength(1);
});

test("a court form that was kept is never shown to another person in the same tab", async ({ page, context }) => {
  const other = await member();
  await db.from("profiles").update({ is_admin: true }).eq("id", other.id).throwOnError();
  const id = await addCourt();
  await open(page, `/admin/courts/${id}`);
  // The second person types the second time
  for (const [path, before, next] of [[`/admin/courts/${id}`, name, other], ["/admin/courts/new", "", admin]] as const) {
    await page.goto(path);
    await field(page, "ชื่อสนาม").fill("พิมพ์โดยคนก่อน");
    await context.clearCookies();
    await button(page, "บันทึก").click();
    await expect(heading(page, "เข้าสู่ระบบ")).toBeVisible();
    await field(page, "Username").fill(next.username);
    await field(page, "รหัสผ่าน").fill(next.password);
    await button(page, "เข้าสู่ระบบ").click();
    await expect(page).toHaveURL(path);
    await expect.poll(() => page.evaluate(() => sessionStorage.length)).toBe(0);
    await expect(field(page, "ชื่อสนาม")).toHaveValue(before);
  }
});

test("AC-GS-003-7, 8, 11 and 12: a group follows the opening hours that Admin saved on the page", async ({ page }) => {
  await open(page, "/admin/courts/new");
  await fillNeeded(page);
  await field(page, "เวลาเปิด").fill("จันทร์-ศุกร์ 10.00-23.00 น., เสาร์ 9:00-22:00"); // closed on Sundays
  await button(page, "บันทึก").click();
  await expect(page).toHaveURL("/admin/courts");
  const [court] = await find(name);
  await page.goto(`/groups/new?court=${court.id}`);
  await field(page, "ชื่อก๊วน").fill("ก๊วนทดสอบ");
  await field(page, "จำนวนคอร์ท").fill("1");
  await field(page, "รับได้กี่คน").fill("4");
  const saturday = await field(page, "วันที่").inputValue();
  const after = (days: number) => new Date(Date.parse(saturday) + days * 86400_000).toISOString().slice(0, 10);
  const day = field(page, "วันที่"), end = field(page, "เวลาจบ");
  const tooLate = (time: string) => page.getByText(`สนามปิด ${time} น. เลือกเวลาจบไม่เกินเวลานี้`);
  const closed = page.getByText("สนามปิดในวันที่เลือก เลือกวันอื่น");

  await end.selectOption("22:30");
  await button(page, "สร้างก๊วน").click();
  await expect(tooLate("22:00")).toBeVisible();
  await day.selectOption(after(1)); // Sunday
  await expect(closed).toBeVisible();
  await day.selectOption(after(2)); // Monday
  await expect(closed).toHaveCount(0);
  await expect(tooLate("22:00")).toHaveCount(0);
  await end.selectOption("23:30");
  await expect(tooLate("23:00")).toBeVisible();

  const start = field(page, "เวลาเริ่ม");
  await start.selectOption("09:30"); // opens at 10:00 on Mondays, at 9:00 on Saturdays
  const notOpen = page.getByText("สนามเปิด 10:00 น. เลือกเวลาเริ่มตั้งแต่เวลานี้");
  await expect(notOpen).toBeVisible();
  await day.selectOption(saturday);
  await expect(notOpen).toHaveCount(0);
  await day.selectOption(after(2));
  await start.selectOption("19:00");

  // Admin changes the hours while the form is open: the system uses the new ones
  await end.selectOption("23:00");
  const second = await page.context().newPage();
  await second.goto(`/admin/courts/${court.id}`);
  await field(second, "เวลาเปิด").fill("10:00-21:00");
  await button(second, "บันทึก").click();
  await expect(second).toHaveURL("/admin/courts");
  await button(page, "สร้างก๊วน").click();
  await expect(tooLate("21:00")).toBeVisible();
  expect((await db.from("groups").select("id").eq("organizer_id", admin.id).throwOnError()).data).toEqual([]);

  await end.selectOption("21:00");
  await button(page, "สร้างก๊วน").click();
  await expect(page.getByText("สร้างก๊วนแล้ว")).toBeVisible();
});

test("AC-CS-016-3: the save button says it is saving and sends once", async ({ page }) => {
  await open(page, "/admin/courts/new");
  await fillNeeded(page);
  let sent = 0;
  await page.route("**/admin/courts/new", async (route) => {
    if (route.request().method() === "POST") {
      sent++;
      await new Promise((done) => setTimeout(done, 1000));
    }
    await route.continue();
  });
  await button(page, "บันทึก").click();
  await expect(button(page, "กำลังบันทึก")).toBeVisible();
  await button(page, "กำลังบันทึก").click({ force: true });
  await expect(page).toHaveURL("/admin/courts");
  expect(sent).toBe(1);
  expect(await find(name)).toHaveLength(1);
});

test("the pages fit every size with a very long name, and a wrong number is a missing page", async ({ page }) => {
  name = `${LONG} ${admin.username}`;
  const id = await addCourt({ p_address: LONG });
  await open(page, "/admin/courts/999999999");
  await expect(heading(page, "ไม่พบหน้านี้")).toBeVisible();
  for (const path of ["/admin/courts", `/admin/courts/${id}`]) {
    await page.goto(path);
    await expect(page.getByText(name).first()).toBeVisible();
    for (const width of [360, 820, 821, 1023, 1024, 1280]) {
      await page.setViewportSize({ width, height: 740 });
      expect(await pageWidth(page), `${path} ${width}`).toBeLessThanOrEqual(width);
      expect(await tooSmall(page), `${path} ${width}`).toEqual([]);
    }
  }
});

test("everything works with a keyboard alone", async ({ page }) => {
  await addCourt();
  await open(page);
  const hide = button(page, `ซ่อน ${name}`);
  await hide.focus();
  await page.keyboard.press("Enter");
  await expect(question(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(hide).toBeFocused();
  await page.goto("/admin/courts/new");
  await expect(button(page, "บันทึก")).toBeEnabled();
  expect(await controls(page).count()).toBeGreaterThan(isComputer(page) ? 8 : 7);
  await field(page, "ชื่อสนาม").press("Enter");
  await invalid(page, "เขต", "เลือกเขต");
});

test("after an update of the site: the court form and the list say to load the page again, and keep what was typed", async ({ page }) => {
  await open(page, "/admin/courts/new");
  await fillNeeded(page);
  await field(page, "เบอร์โทร").fill("02-000-0000");
  const saving = await update(page);
  await button(page, "บันทึก").click();
  await loadAgain(page, saving);
  await expect(field(page, "ชื่อสนาม")).toHaveValue(name);
  await expect(field(page, "เขต")).toHaveValue("พระนคร");
  await expect(field(page, "เบอร์โทร")).toHaveValue("02-000-0000");
  await expect(field(page, "วัน")).toHaveValue(String(Number(thaiToday().slice(8))));
  expect(await find(name)).toEqual([]);
  await button(page, "บันทึก").click();
  await expect(page).toHaveURL(/\/admin\/courts$/);
  expect(await find(name)).toHaveLength(1);

  await field(page, "ค้นหาชื่อสนาม").fill(name);
  const hiding = await update(page);
  await button(page, `ซ่อน ${name}`).click();
  await question(page).getByRole("button", { name: "ซ่อนสนาม" }).click();
  await loadAgain(page, hiding);
  await expect(field(page, "ค้นหาชื่อสนาม")).toHaveValue(name);
  await expect(row(page, name)).toContainText("แสดงอยู่");
});
