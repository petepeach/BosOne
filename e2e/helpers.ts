import type { Page } from "@playwright/test";

/** The title of the home page is on two lines. */
export const HOME_TITLE = /^ค้นหาสนาม\s*แบดมินตัน$/;
export const heading = (page: Page, name: string | RegExp) => page.getByRole("heading", { level: 1, name });
export const menu = (page: Page) => page.getByRole("navigation", { name: "เมนูหลัก" });
export const isComputer = (page: Page) => page.viewportSize()!.width >= 1024;
/**
 * Everything the Tab key reaches. The second copy of the moving districts is left out. On the home page the button of
 * a closed court is included: it shows as soon as the keyboard reaches that court. A button that is off for good, such as
 * the map of a court without a position, is left out. One that only waits for the page to be ready still counts.
 */
export const controls = (page: Page) =>
  page.locator(':is(a, button, input):visible:not([tabindex="-1"], .off:disabled), .panel-info a');

/** Links and buttons that are smaller than a finger. */
export const tooSmall = (page: Page) =>
  page.locator("a:visible, button:visible").evaluateAll((all) =>
    all.filter((e) => e.getBoundingClientRect().height < 44 || e.getBoundingClientRect().width < 44).map((e) => e.textContent),
  );
export const pageWidth = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth);

/** As on a very slow connection: the page is there, its scripts wait until the answer of this function is called. */
export async function holdScripts(page: Page) {
  let open = () => {};
  const wait = new Promise<void>((done) => (open = done));
  await page.route(/\.js(\?|$)/, async (route) => {
    await wait;
    await route.continue().catch(() => {}); // the page may have moved on
  });
  return open;
}
