import { expect, test, type Page } from "@playwright/test";
import { DISTRICTS } from "../lib/districts";
import { HOME_TITLE, heading, isComputer } from "./helpers";

const running = (page: Page) =>
  page.evaluate(() =>
    document.getAnimations().filter((a) => {
      const target = (a.effect as KeyframeEffect).target as Element;
      return a.playState === "running" && target.closest(".hero, .belt");
    }).length,
  );

test("AC-CS-019-1: a guest sees the districts, the four services and at most five courts", async ({ page }) => {
  await page.goto("/");
  await expect(heading(page, HOME_TITLE)).toBeVisible();
  await expect(page.locator(".belt a:not([aria-hidden])")).toHaveText([...DISTRICTS]);
  await expect(page.locator(".service h3")).toHaveText(["หาสนาม", "เข้าก๊วน", "จัดก๊วน", "ก๊วนของฉัน"]);
  await expect(page.locator("a.service")).toHaveCount(1);
  await expect(page.locator(".panel")).toHaveCount(5);
  await expect(page.getByText("สนามเก่าสมมติ")).toHaveCount(0);
});

test("AC-CS-019-2: recommended courts follow the rule and show no distance", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "สนามแนะนำในกรุงเทพฯ" })).toBeVisible();
  await expect(page.locator(".panel-info h3")).toHaveText([
    "สนามแบดลูกขนไก่ทอง",
    "สนามตัวอย่างลาดพร้าว",
    "คอร์ทตัวอย่างบางนา",
    /^ศูนย์ฝึกแบดมินตัน/,
    "บ้านแบดริมคลอง", // fills the fifth place: no price, but checked last of the rest
  ]);
  await expect(page.locator(".recommended")).not.toContainText("กม.");
});

test("a district name opens its courts", async ({ page }) => {
  await page.goto("/");
  const link = page.locator(".belt").getByRole("link", { name: "บางกะปิ", exact: true });
  await link.focus(); // stops the row, like a keyboard would
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "พบ 3 สนามในเขตบางกะปิ" })).toBeVisible();
});

test("the service box and the button open the court list", async ({ page }) => {
  for (const name of [/หาสนาม/, /ดูสนามทั้งหมด/]) {
    await page.goto("/");
    await page.getByRole("main").getByRole("link", { name }).click();
    await expect(heading(page, /^ค้นหาสนาม$/)).toBeVisible();
    await expect(page).toHaveURL("/courts");
  }
});

test("pressing a court opens it and closes the others", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "คอร์ทตัวอย่างบางนา เขตบางนา" }).click();
  await expect(page.getByRole("heading", { name: "คอร์ทตัวอย่างบางนา" })).toBeVisible();
  await expect(page.locator('.panel [aria-expanded="true"]')).toHaveCount(1);
  await expect(page.getByRole("heading", { name: "สนามแบดลูกขนไก่ทอง" })).toBeHidden();
});

test("AC-CS-019-5: the pause button stops every moving picture, and starts it again", async ({ page }) => {
  await page.goto("/");
  await expect.poll(() => running(page)).toBeGreaterThan(5);
  await page.getByRole("button", { name: "หยุดภาพเคลื่อนไหว" }).first().click();
  await expect.poll(() => running(page)).toBe(0);
  const place = () => page.locator(".belt > div").evaluate((e) => e.getBoundingClientRect().x);
  await page.waitForTimeout(200);
  const before = await place();
  await page.waitForTimeout(500);
  expect(await place()).toBe(before);
  await expect(page.getByRole("button", { name: "เล่นภาพเคลื่อนไหว" })).toHaveCount(2);
  await page.getByRole("button", { name: "เล่นภาพเคลื่อนไหว" }).first().click();
  await expect.poll(() => running(page)).toBeGreaterThan(5);
});

test("AC-CS-019-5: nothing moves when the device asks for less motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(heading(page, HOME_TITLE)).toBeVisible();
  await expect.poll(() => running(page)).toBe(0);
  await expect(page.getByRole("button", { name: "หยุดภาพเคลื่อนไหว" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "บริการของ BOS" })).toBeVisible();
});

test("the drawing gets its colour while scrolling, and starts in the right place without the script", async ({ page, browser }) => {
  await page.goto("/");
  const circle = (p: Page) => p.locator(".ring").evaluate((e) => {
    const { x, y, width } = e.getBoundingClientRect();
    return { x, y, width };
  });
  await expect(page.locator(".stage")).toHaveAttribute("data-moved", "false");
  const first = await circle(page);

  const plain = await browser.newContext({ javaScriptEnabled: false, viewport: page.viewportSize()! });
  const other = await plain.newPage();
  await other.goto(page.url());
  const unscripted = await circle(other);
  expect(Math.abs(unscripted.x - first.x)).toBeLessThan(12);
  expect(Math.abs(unscripted.width - first.width)).toBeLessThan(12);
  await plain.close();

  await page.evaluate(() => window.scrollTo(0, window.innerHeight * 1.5));
  await expect.poll(async () => (await circle(page)).width).toBeGreaterThan(first.width * 2);
  await expect(page.getByRole("button", { name: "เลื่อนลง" })).toBeHidden();
});

test("the button in the opening goes to the districts", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "เลื่อนลง" }).click();
  await expect(page.getByRole("heading", { name: /ค้นหาได้ครบ/ })).toBeInViewport();
});

test("the right drawing for the screen size", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(isComputer(page) ? ".colour .for-computer" : ".colour .for-phone")).toBeVisible();
  await expect(page.locator(isComputer(page) ? ".colour .for-phone" : ".colour .for-computer")).toBeHidden();
});
