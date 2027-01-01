import { expect, test, type Page } from "@playwright/test";
import { DISTRICTS } from "../lib/districts";
import { heading } from "./helpers";

// These tests use the made-up courts in supabase/seed.sql.
const ALL = [
  "คอร์ทตัวอย่างบางนา",
  "คอร์ทสมมติ หัวหมาก",
  "บ้านแบดริมคลอง",
  "แบดฮอลล์สมมติ",
  "ศูนย์ฝึกแบดมินตันตัวอย่างชื่อยาวมากสำหรับทดสอบการขึ้นบรรทัดใหม่บนมือถือ",
  "สนามตัวอย่างลาดพร้าว",
  "สนามแบดลูกขนไก่ทอง",
];
const names = (page: Page) => page.locator(".court h3");
const title = (page: Page, name: string) => page.getByRole("heading", { level: 2, name, exact: true });
const picker = (page: Page) => page.getByRole("dialog", { name: "เลือกเขต" });
const search = (page: Page) => page.getByRole("textbox", { name: "พิมพ์ชื่อเขต" });
const options = (page: Page) => page.locator(".picker-list > button");
async function openPicker(page: Page) {
  await page.getByRole("button", { name: "เลือกเขต" }).click();
  await expect(picker(page)).toBeVisible();
}
async function choose(page: Page, district: string) {
  await openPicker(page);
  await options(page).filter({ has: page.locator("b", { hasText: new RegExp(`^${district}$`) }) }).click();
  await expect(picker(page)).toBeHidden();
}

test.beforeEach(async ({ page }) => {
  await page.goto("/courts");
  await expect(heading(page, "ค้นหาสนาม")).toBeVisible();
});

test("AC-CS-001: a guest sees every shown court by name, with the count, and no hidden court", async ({ page }) => {
  await expect(names(page)).toHaveText(ALL);
  await expect(title(page, "พบ 7 สนามในกรุงเทพฯ")).toBeVisible();
  await expect(page).toHaveURL("/courts");
  expect(await page.content()).not.toContain("สนามเก่าสมมติ");
});

test("AC-CS-002-1 and 3: choosing a district, then every district", async ({ page }) => {
  await choose(page, "บางกะปิ");
  await expect(names(page)).toHaveText(["คอร์ทสมมติ หัวหมาก", "บ้านแบดริมคลอง", "สนามแบดลูกขนไก่ทอง"]);
  await expect(title(page, "พบ 3 สนามในเขตบางกะปิ")).toBeVisible();
  await expect(page.getByRole("button", { name: "เลือกเขต เขตบางกะปิ" })).toBeVisible();
  await choose(page, "ทุกเขต");
  await expect(names(page)).toHaveText(ALL);
  await expect(page.getByRole("button", { name: "เลือกเขต ทุกเขต" })).toBeVisible();
});

test("AC-CS-002-2: the list has every district in order, with its number of courts", async ({ page }) => {
  await openPicker(page);
  await expect(options(page).locator("b")).toHaveText(["ทุกเขต", ...DISTRICTS]);
  const counts: Record<string, number> = { ทุกเขต: 7, บางกะปิ: 3, บางนา: 1, จตุจักร: 1, ลาดพร้าว: 1, ห้วยขวาง: 1 };
  await expect(options(page).locator("span")).toHaveText(
    ["ทุกเขต", ...DISTRICTS].map((name) => (counts[name] ? `${counts[name]} สนาม` : "ยังไม่มีสนาม")),
  );
});

test("AC-CS-002-5 and 6: searching for a district", async ({ page }) => {
  await openPicker(page);
  await search(page).fill("บาง");
  await expect(options(page).locator("b")).toHaveText(DISTRICTS.filter((name) => name.includes("บาง")));
  await search(page).fill("เชียงใหม่");
  await expect(page.getByRole("heading", { name: "ไม่พบเขตนี้" })).toBeVisible();
  await expect(options(page)).toHaveCount(0);
  await page.getByRole("button", { name: "ล้าง" }).click();
  await expect(options(page)).toHaveCount(51);
  await expect(search(page)).toHaveValue("");
  await expect(search(page)).toBeFocused();
});

test("AC-CS-003: a district without courts, or with only hidden ones, and the ways on", async ({ page }) => {
  const empty = title(page, "ยังไม่มีสนามในเขตนี้ ลองเลือกเขตอื่น");
  await choose(page, "พระนคร");
  await expect(empty).toBeVisible();
  await expect(names(page)).toHaveCount(0);
  await choose(page, "บางนา");
  await expect(names(page)).toHaveText(["คอร์ทตัวอย่างบางนา"]);
  await expect(empty).toHaveCount(0);
  await choose(page, "บางเขน"); // its only court is hidden
  await expect(empty).toBeVisible();
  await page.getByRole("button", { name: "ดูทุกเขต" }).click();
  await expect(names(page)).toHaveText(ALL);
  await expect(page.getByRole("button", { name: "เลือกเขต ทุกเขต" })).toBeVisible();
});

test("AC-CS-004: a card shows every detail, and says when one is missing", async ({ page }) => {
  const card = (name: string) => page.locator(".court").filter({ hasText: name });
  const full = card("คอร์ทตัวอย่างบางนา");
  for (const text of ["77 ถ.สมมติ แขวงบางนาใต้ เขตบางนา", "เปิด 10:00–23:00 น.", "190 บาทต่อชั่วโมง", "ตรวจข้อมูลล่าสุด 3 ธ.ค. 2569"]) {
    await expect(full).toContainText(text);
  }
  await expect(full).not.toContainText("ไม่มีข้อมูล");
  await expect(card("แบดฮอลล์สมมติ")).toContainText("เวลาเปิด: ไม่มีข้อมูล");
  await expect(card("แบดฮอลล์สมมติ")).toContainText("ราคา: ไม่มีข้อมูล");
  await expect(card("บ้านแบดริมคลอง")).toContainText("เปิด 10:00–22:00 น.");
  await expect(card("บ้านแบดริมคลอง")).toContainText("ราคา: ไม่มีข้อมูล");
});

test("a chosen district is in the address: links, reload, Back and Forward work", async ({ page }) => {
  await choose(page, "บางนา");
  await choose(page, "ลาดพร้าว");
  await expect(page).toHaveURL("/courts?district=" + encodeURIComponent("ลาดพร้าว"));
  await page.reload();
  await expect(names(page)).toHaveText(["สนามตัวอย่างลาดพร้าว"]);
  await page.goBack();
  await expect(names(page)).toHaveText(["คอร์ทตัวอย่างบางนา"]);
  await page.goBack();
  await expect(names(page)).toHaveText(ALL);
  await page.goForward();
  await expect(names(page)).toHaveText(["คอร์ทตัวอย่างบางนา"]);
});

test("the list follows the address when Back is pressed twice quickly", async ({ page }) => {
  // Without the fix this went wrong in about one of seven tries in Safari, so it is tried several times.
  for (let i = 0; i < 6; i++) {
    await choose(page, "บางนา");
    await choose(page, "ลาดพร้าว");
    await page.reload();
    await expect(names(page)).toHaveText(["สนามตัวอย่างลาดพร้าว"]);
    await page.goBack();
    await expect(names(page)).toHaveText(["คอร์ทตัวอย่างบางนา"]);
    await page.goBack();
    await expect(page).toHaveURL("/courts");
    await expect(names(page)).toHaveText(ALL);
  }
});

test("a district chosen right after Back on a slow connection stays chosen", async ({ page }) => {
  test.slow();
  for (const name of ["บางนา", "จตุจักร", "ลาดพร้าว"]) await choose(page, name);
  await expect(title(page, "พบ 1 สนามในเขตลาดพร้าว")).toBeVisible();
  await page.reload();
  await expect(title(page, "พบ 1 สนามในเขตลาดพร้าว")).toBeVisible();
  // Without the fix the page asked the server again after each Back, and could then open the old address once more.
  const asked: string[] = [];
  await page.route(/\/courts(\?|$)/, async (route) => {
    const request = route.request();
    if (!request.headers()["next-router-prefetch"]) asked.push(request.resourceType());
    await new Promise((done) => setTimeout(done, 1000));
    await route.continue().catch(() => {}); // the page may have moved on
  });
  await page.goBack();
  await page.goBack();
  await expect(title(page, "พบ 1 สนามในเขตบางนา")).toBeVisible();
  await choose(page, "บางกะปิ");
  await page.waitForTimeout(2500); // enough for an answer that should not come
  await expect(page).toHaveURL("/courts?district=" + encodeURIComponent("บางกะปิ"));
  await expect(title(page, "พบ 3 สนามในเขตบางกะปิ")).toBeVisible();
  await page.goBack();
  await expect(title(page, "พบ 1 สนามในเขตบางนา")).toBeVisible();
  expect(asked).toEqual([]);
});

test("an unknown district in the address shows every court", async ({ page }) => {
  for (const query of ["district=", "district=nowhere", "district=%00", "district=a&district=b", "district=%3Cscript%3E"]) {
    await page.goto(`/courts?${query}`);
    await expect(names(page), query).toHaveText(ALL);
  }
});

test("the district list works with a keyboard, and closes in every usual way", async ({ page }) => {
  const field = page.getByRole("button", { name: "เลือกเขต" });
  await field.focus();
  await page.keyboard.press("Enter");
  await search(page).fill("ลาดพร้าว");
  await options(page).first().focus();
  await page.keyboard.press("Enter");
  await expect(names(page)).toHaveText(["สนามตัวอย่างลาดพร้าว"]);

  await openPicker(page);
  await page.keyboard.press("Escape");
  await expect(picker(page)).toBeHidden();
  await expect(field).toBeFocused();
  await openPicker(page);
  await page.getByRole("button", { name: "ปิด" }).click();
  await expect(picker(page)).toBeHidden();
  await openPicker(page);
  await page.mouse.click(5, 5);
  await expect(picker(page)).toBeHidden();
  await expect(names(page)).toHaveText(["สนามตัวอย่างลาดพร้าว"]);
});

test("the district list fits the screen and its buttons are big enough", async ({ page }) => {
  await openPicker(page);
  // Wait until it has finished sliding in.
  await picker(page).evaluate((e) => Promise.all(e.getAnimations().map((a) => a.finished)));
  const box = (await picker(page).boundingBox())!;
  const { width, height } = page.viewportSize()!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(width);
  expect(box.y + box.height).toBeLessThanOrEqual(height + 1);
  for (const one of [options(page).first(), page.getByRole("button", { name: "ปิด" })]) {
    expect((await one.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }
  await options(page).last().scrollIntoViewIfNeeded();
  await expect(options(page).last()).toBeInViewport();
});

test("AC-CS-009-1: opening a page never asks for a position, and buttons for unfinished features are hidden", async ({ page }) => {
  await page.addInitScript(() => {
    navigator.geolocation.getCurrentPosition = () => { document.title = "asked"; };
    navigator.geolocation.watchPosition = () => { document.title = "asked"; return 0; };
  });
  for (const path of ["/", "/courts"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    // The home page has both on purpose: log in in its menu, see home-menu.spec.ts, and create a group at its end.
    for (const name of path === "/" ? [] : [/สร้างก๊วน/, /เข้าสู่ระบบ/]) {
      await expect(page.getByRole("button", { name }).or(page.getByRole("link", { name }))).toHaveCount(0);
    }
    expect(await page.title()).not.toBe("asked");
  }
});
