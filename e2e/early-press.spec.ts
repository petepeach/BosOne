import { expect, test, type Page } from "@playwright/test";
import { holdScripts, isComputer, menu } from "./helpers";

// On a slow connection people press a button before the script of the page is there. That press must count.
const HERE = { latitude: 13.7572, longitude: 100.64 };

/** Opens a page whose scripts wait until the answer of this function is called. */
async function openSlowly(page: Page, path: string) {
  const open = await holdScripts(page);
  await page.goto(path, { waitUntil: "commit" });
  return open;
}
const allowPosition = (page: Page) =>
  page.addInitScript((coords) => {
    navigator.geolocation.getCurrentPosition = (done) =>
      setTimeout(() => done({ coords: { ...coords, accuracy: 20 } } as GeolocationPosition), 50);
  }, HERE);

test("the menu button of the home page, pressed early, opens the menu", async ({ page }) => {
  test.skip(isComputer(page), "computers show the whole menu");
  const open = await openSlowly(page, "/");
  const button = page.locator(".burger");
  await button.click();
  await button.click(); // pressing again because nothing happened must not close it
  await expect(menu(page)).toBeHidden();
  open();
  await expect(menu(page)).toBeVisible();
  await expect(button).toHaveAccessibleName("ปิดเมนู");
  await page.waitForTimeout(300);
  await expect(menu(page)).toBeVisible();
  await button.click(); // and from now on it works as always
  await expect(menu(page)).toBeHidden();
});

test("the button for near courts on the home page, pressed early, finds them", async ({ page }) => {
  await allowPosition(page);
  const open = await openSlowly(page, "/");
  await page.locator(".stage-buttons button").click();
  open();
  await expect(page.getByRole("heading", { name: "สนามใกล้คุณ" })).toBeInViewport();
  await expect(page.locator(".panel-info h3").first()).toHaveText("คอร์ทสมมติ หัวหมาก");
});

test("the same press also counts for someone who allowed the position before", async ({ page, context, browserName }) => {
  test.skip(browserName !== "chromium", "only Chromium can be told that it was allowed");
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation(HERE);
  const open = await openSlowly(page, "/");
  await page.locator(".stage-buttons button").click();
  open();
  await expect(page.getByRole("heading", { name: "สนามใกล้คุณ" })).toBeInViewport();
});

test("the district field, pressed early, opens the list", async ({ page }) => {
  const open = await openSlowly(page, "/courts");
  const list = page.getByRole("dialog", { name: "เลือกเขต" });
  await page.locator(".district-field").click();
  await expect(list).toBeHidden();
  open();
  await expect(list).toBeVisible();
  await list.getByRole("button", { name: "ปิด" }).click();
  await expect(list).toBeHidden();
  await page.waitForTimeout(300);
  await expect(list).toBeHidden(); // it counts once
});

test("the near button of the court list, pressed early, sorts by distance", async ({ page }) => {
  await allowPosition(page);
  const open = await openSlowly(page, "/courts");
  await page.locator(".near-button").click();
  open();
  await expect(page.getByRole("heading", { name: /เรียงจากใกล้ไปไกล/ })).toBeVisible();
});

test("only the last early press counts, and without one nothing opens", async ({ page }) => {
  let open = await openSlowly(page, "/courts");
  await page.locator(".near-button").click();
  await page.locator(".district-field").click();
  open();
  const list = page.getByRole("dialog", { name: "เลือกเขต" });
  await expect(list).toBeVisible();
  await expect(page.locator(".near-button")).toHaveAttribute("aria-disabled", "false");

  await page.unrouteAll({ behavior: "ignoreErrors" });
  open = await openSlowly(page, "/courts");
  await expect(page.locator(".district-field")).toBeVisible();
  open();
  await expect(page.locator(".district-field")).not.toHaveAttribute("data-early");
  await page.waitForTimeout(300);
  await expect(list).toBeHidden();
});
