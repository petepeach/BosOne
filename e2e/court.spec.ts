import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { heading, isComputer, menu, pageWidth } from "./helpers";
import { BROKEN } from "./people";

// These tests use the made-up courts in supabase/seed.sql. Their numbers follow the order in that file.
const GOLD = "สนามแบดลูกขนไก่ทอง"; // 1: has every detail
const LONG = /^ศูนย์ฝึกแบดมินตันตัวอย่าง/; // 6: no phone, no position
const BARE = "แบดฮอลล์สมมติ"; // 7: no hours, price or position
const HIDDEN = "สนามเก่าสมมติ"; // 8
const value = (page: Page, label: string) =>
  page.locator("dl > div").filter({ has: page.locator("dt", { hasText: label }) }).locator("dd");
const call = (page: Page) => page.getByRole("link", { name: "โทร", exact: true });
const copy = (page: Page) => page.getByRole("button", { name: "คัดลอกเบอร์" });
/** A button that opens the window, or a link when there is no key. */
const map = (page: Page) => page.locator(".contact").locator("> a, > button").filter({ hasText: "เปิดแผนที่" });

test("AC-CS-005-1: a guest presses a card and sees every detail of that court", async ({ page }) => {
  await page.goto("/courts");
  // In a corner, not on the name: the whole card opens the court.
  await page.locator(".court").filter({ hasText: GOLD }).click({ position: { x: 12, y: 12 } });
  await expect(heading(page, GOLD)).toBeVisible();
  await expect(page).toHaveURL("/courts/1");
  await expect(page).toHaveTitle("BOS: รายละเอียดสนาม");
  await expect(page.locator(".court-top p")).toHaveText("เขตบางกะปิ");
  await expect(value(page, "ราคา")).toHaveText("180 บาทต่อชั่วโมง");
  await expect(value(page, "เวลาเปิด")).toHaveText("09:00–23:00 น.");
  await expect(value(page, "ที่อยู่")).toHaveText("99/9 ถ.ตัวอย่าง แขวงคลองจั่น เขตบางกะปิ กรุงเทพฯ");
  await expect(value(page, "เบอร์โทร")).toHaveText("02-000-0001");
  await expect(value(page, "ตรวจล่าสุด")).toHaveText("20 ธ.ค. 2569");
  const picture = page.locator(".court-top-picture img");
  await expect.poll(() => picture.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
  await expect(menu(page).getByRole("link", { name: "สนาม", exact: true })).toHaveAttribute("aria-current", "page");
});

test("AC-CS-005-2: the call button holds the number of this court", async ({ page }) => {
  await page.goto("/courts/1");
  await expect(call(page)).toHaveAttribute("href", "tel:020000001");
});

test("AC-CS-005-3: the page says there is no booking, and has no button for it", async ({ page }) => {
  await page.goto("/courts/1");
  await expect(page.getByText("BOS ยังไม่มีการจองสนาม กรุณาโทรจองกับสนามโดยตรง")).toBeVisible();
  await expect(page.getByRole("main").locator("a, button").filter({ hasText: /จอง|จ่าย|ชำระ|สร้างก๊วน/ })).toHaveCount(0);
});

test("AC-CS-005-4: a hidden court, a missing court and a wrong number all show the missing page", async ({ page }) => {
  for (const id of ["8", "999999", "0", "-1", "1.5", "1e0", "abc", "9".repeat(30), "1%20or%201=1"]) {
    const response = await page.goto(`/courts/${id}`);
    // A well-formed number answers before the database does, so search engines are told not to list it instead.
    if (["8", "999999"].includes(id)) await expect(page.locator('meta[name="robots"][content*="noindex"]').first(), id).toBeAttached();
    else expect(response!.status(), id).toBe(404);
    await expect(heading(page, "ไม่พบหน้านี้"), id).toBeVisible();
    expect(await response!.text(), id).not.toContain(HIDDEN);
    expect(await page.content(), id).not.toContain(HIDDEN);
  }
  await page.getByRole("link", { name: "กลับหน้าแรก" }).click();
  await expect(page).toHaveURL("/");
});

test("AC-CS-005-5: on a computer the number can be copied, and calling stays on the page", async ({ page }) => {
  await page.addInitScript(() => {
    const clipboard = { writeText: async (text: string) => void ((window as unknown as { copied: string }).copied = text) };
    Object.defineProperty(navigator, "clipboard", { value: clipboard });
  });
  await page.goto("/courts/1");
  await expect(heading(page, GOLD)).toBeVisible();
  if (!isComputer(page)) return expect(copy(page)).toBeHidden();
  await copy(page).click();
  const message = page.getByRole("status").getByText("คัดลอกเบอร์แล้ว");
  await expect(message).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { copied: string }).copied)).toBe("02-000-0001");
  await expect(message).toHaveCount(0); // leaves by itself
  await call(page).click();
  await expect(page).toHaveURL("/courts/1");
  await expect(value(page, "เบอร์โทร")).toHaveText("02-000-0001");
});

test("AC-CS-005-6: when the browser refuses to copy, the number stays and is selected", async ({ page }) => {
  test.skip(!isComputer(page), "the copy button is for computers");
  for (const refuse of [
    () => Object.defineProperty(navigator, "clipboard", { value: { writeText: () => Promise.reject(new Error("no")) } }),
    () => Object.defineProperty(navigator, "clipboard", { value: undefined }),
  ]) {
    await page.addInitScript(refuse);
    await page.goto("/courts/1");
    await copy(page).click();
    await expect.poll(() => page.evaluate(() => String(window.getSelection()))).toBe("02-000-0001");
    await expect(value(page, "เบอร์โทร")).toHaveText("02-000-0001");
    await expect(page.getByText("คัดลอกเบอร์แล้ว")).toHaveCount(0);
  }
});

test("AC-CS-004-2 and 3: missing details say so, and there is nothing to call or copy", async ({ page }) => {
  await page.goto("/courts/7");
  await expect(heading(page, BARE)).toBeVisible();
  await expect(value(page, "ราคา")).toHaveText("ไม่มีข้อมูล");
  await expect(value(page, "เวลาเปิด")).toHaveText("ไม่มีข้อมูล");
  await page.goto("/courts/6");
  await expect(heading(page, LONG)).toBeVisible();
  await expect(value(page, "เบอร์โทร")).toHaveText("ไม่มีข้อมูล");
  await expect(call(page)).toHaveCount(0);
  await expect(copy(page)).toHaveCount(0);
  await expect(value(page, "ราคา").locator("li")).toHaveText(["ก่อน 17:00 180", "หลัง 17:00 220"]);
  await expect(value(page, "ราคา")).toContainText("บาทต่อชั่วโมง");
  const [when, price] = await Promise.all(["span", "b"].map(async (part) => (await value(page, "ราคา").locator("li").first().locator(part).boundingBox())!));
  expect(price.x, "on one line").toBeGreaterThan(when.x + when.width);
});

/** Answers for Google and keeps what was asked: tests must not depend on another website. */
async function pretendGoogle(context: BrowserContext) {
  const asked: URL[] = [];
  await context.route(/^https:\/\/[^/]*google/, (route) => {
    asked.push(new URL(route.request().url()));
    return route.fulfill({ contentType: "text/html", body: '<body style="margin:0;height:100vh;background:#cde">map</body>' });
  });
  return asked;
}
const mapWindow = (page: Page) => page.getByRole("dialog", { name: /^แผนที่/ });

for (const [id, name, place] of [[1, GOLD, "13.77,100.64"], [5, "คอร์ทตัวอย่างบางนา", "13.66,100.63"]] as const) {
  test(`AC-CS-006-1 and 3: the map of court ${id} opens in a window, and from there in a new tab`, async ({ page, context }) => {
    const asked = await pretendGoogle(context);
    await page.goto(`/courts/${id}`);
    await expect(heading(page, name)).toBeVisible();
    await page.waitForLoadState("networkidle");
    expect(asked, "nothing is asked before the window opens").toEqual([]);
    await map(page).click();
    await expect(mapWindow(page)).toBeVisible();
    await expect(mapWindow(page).frameLocator("iframe").getByText("map")).toBeVisible();
    expect(asked).toHaveLength(1);
    expect(asked[0].pathname).toBe("/maps/embed/v1/place");
    expect(asked[0].searchParams.get("q")).toBe(place);
    expect(asked[0].searchParams.get("key")).toBe("test-key");

    const opened = context.waitForEvent("page");
    await mapWindow(page).getByRole("link", { name: /^เปิดใน Google Maps/ }).click();
    expect(new URL((await opened).url()).searchParams.get("query")).toBe(place);
    await expect(page).toHaveURL(`/courts/${id}`);
    await expect(mapWindow(page)).toBeVisible();
  });
}

test("AC-CS-006-2: without a position the map button is grey and does nothing, and the address stays", async ({ page, context }) => {
  const asked = await pretendGoogle(context);
  for (const url of ["/courts/6", "/courts/7", `${BROKEN}/courts/6`]) {
    await page.goto(url);
    await expect(map(page)).toBeVisible();
    await expect(page.getByRole("button", { name: "เปิดแผนที่", exact: true })).toBeDisabled();
    await expect(map(page)).toHaveCSS("background-color", "rgb(217, 225, 234)");
    await map(page).click({ force: true });
    if (!isComputer(page)) await map(page).dispatchEvent("touchend");
    await map(page).evaluate((button) => button.focus());
    await expect(map(page)).not.toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(value(page, "ที่อยู่")).toContainText("กรุงเทพฯ");
    await expect(page.locator(".map-credit")).toHaveCount(0); // nothing on this page comes from the map data
  }
  expect(asked).toEqual([]);
  expect(context.pages()).toHaveLength(1);
});

test("the sources of the positions are named with links, on the list and on a court", async ({ page }) => {
  for (const url of ["/courts", "/courts/1"]) {
    await page.goto(url);
    const credit = page.locator(".map-credit");
    await expect(credit).toBeVisible();
    await expect(credit.getByRole("link", { name: /^© OpenStreetMap contributors/ })).toHaveAttribute("href", "https://www.openstreetmap.org/copyright");
    await expect(credit.getByRole("link", { name: /^Overture Maps Foundation/ })).toHaveAttribute("href", "https://docs.overturemaps.org/attribution/");
    expect(await pageWidth(page)).toBeLessThanOrEqual(page.viewportSize()!.width);
  }
});

test("AC-CS-006-4: the window closes with its button, Escape or a press beside it", async ({ page, context }) => {
  await pretendGoogle(context);
  await page.goto("/courts/1");
  for (const close of [
    () => mapWindow(page).getByRole("button", { name: "ปิด" }).click(),
    () => page.keyboard.press("Escape"),
    async () => {
      // After a mouse press on the map, where the keyboard would otherwise belong to Google's page
      await mapWindow(page).locator("iframe").click();
      if (isComputer(page)) await expect(mapWindow(page)).toBeFocused();
      else await mapWindow(page).focus();
      await page.keyboard.press("Escape");
    },
    () => page.mouse.click(5, 5),
  ]) {
    await map(page).click();
    await expect(mapWindow(page).frameLocator("iframe").getByText("map")).toBeVisible();
    await close();
    await expect(mapWindow(page)).toBeHidden();
    await expect(page.locator("iframe")).toHaveCount(0);
    await expect(map(page)).toBeFocused();
    await expect(page).toHaveURL("/courts/1");
    await expect(heading(page, GOLD)).toBeVisible();
  }
});

test("AC-CS-006-5: without a key the map opens in a new tab", async ({ page, context }) => {
  const asked = await pretendGoogle(context);
  for (const [id, place] of [[5, "13.66,100.63"], [1, "13.77,100.64"]] as const) {
    await page.goto(`${BROKEN}/courts/${id}`);
    const opened = context.waitForEvent("page");
    await map(page).click();
    expect(new URL((await opened).url()).searchParams.get("query")).toBe(place);
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page).toHaveURL(`${BROKEN}/courts/${id}`);
  }
  expect(asked.filter((url) => url.pathname.includes("embed"))).toEqual([]);
});

test("the map window fits every size", async ({ page, context }) => {
  await pretendGoogle(context);
  for (const [width, height] of [[320, 568], [360, 740], [740, 360], [820, 1180], [1024, 768], [1440, 900]]) {
    await page.setViewportSize({ width, height });
    await page.goto("/courts/1");
    await map(page).click();
    const frame = (await mapWindow(page).locator("iframe").boundingBox())!;
    expect(frame.height, `${width}`).toBeGreaterThanOrEqual(200); // less is not supported by Google
    expect(frame.width, `${width}`).toBeGreaterThanOrEqual(200);
    expect(await mapWindow(page).evaluate((e) => e.scrollWidth - e.clientWidth), `${width}`).toBe(0);
    expect(await pageWidth(page), `${width}`).toBeLessThanOrEqual(width);
    const out = mapWindow(page).getByRole("link", { name: /^เปิดใน Google Maps/ });
    await out.scrollIntoViewIfNeeded();
    await expect(out).toBeInViewport({ ratio: 0.98 }); // the browser may round a part of a pixel away
  }
});

test("the back button returns to the chosen district, or to the list after a direct link", async ({ page }) => {
  const back = page.getByRole("link", { name: "กลับ", exact: true });
  await page.goto("/courts?district=" + encodeURIComponent("บางกะปิ"));
  await page.getByRole("link", { name: GOLD }).click();
  await expect(heading(page, GOLD)).toBeVisible();
  await back.click();
  await expect(page).toHaveURL("/courts?district=" + encodeURIComponent("บางกะปิ"));
  await expect(page.getByRole("heading", { name: "พบ 3 สนามในเขตบางกะปิ" })).toBeVisible();

  await page.goto("/courts/1");
  await back.click();
  await expect(page).toHaveURL("/courts");
  await expect(heading(page, "ค้นหาสนาม")).toBeVisible();
});

test("the open court on the home page leads to its details and back", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "คอร์ทตัวอย่างบางนา เขตบางนา" }).click();
  await page.getByRole("link", { name: "ดูสนาม คอร์ทตัวอย่างบางนา" }).click();
  await expect(heading(page, "คอร์ทตัวอย่างบางนา")).toBeVisible();
  await expect(page).toHaveURL("/courts/5");
  await page.getByRole("link", { name: "กลับ", exact: true }).click();
  await expect(page).toHaveURL("/");
});

test("details are beside the contact box on a computer and above it on a phone", async ({ page }) => {
  for (const width of [360, 768, 1023, 1024, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/courts/1");
    await expect(heading(page, GOLD)).toBeVisible();
    const [details, contact] = await Promise.all([0, 1].map(async (i) => (await page.locator(".court-page .card").nth(i).boundingBox())!));
    if (width >= 1024) expect(contact.x, `${width}`).toBeGreaterThan(details.x + details.width);
    else expect(contact.y, `${width}`).toBeGreaterThan(details.y + details.height);
    await expect(copy(page)).toBeVisible({ visible: width >= 1024 });
  }
});
