import type { Page } from "@playwright/test";

/** The title of the home page is on two lines. */
export const HOME_TITLE = /^ค้นหาสนาม\s*แบดมินตัน$/;
export const heading = (page: Page, name: string | RegExp) => page.getByRole("heading", { level: 1, name });
export const menu = (page: Page) => page.getByRole("navigation", { name: "เมนูหลัก" });
export const isComputer = (page: Page) => page.viewportSize()!.width >= 1024;
/** Everything a person can press now. The second copy of the moving districts is left out. */
export const controls = (page: Page) => page.locator(':is(a, button, input):visible:not([tabindex="-1"])');

/** Links and buttons that are smaller than a finger. */
export const tooSmall = (page: Page) =>
  page.locator("a:visible, button:visible").evaluateAll((all) =>
    all.filter((e) => e.getBoundingClientRect().height < 44 || e.getBoundingClientRect().width < 44).map((e) => e.textContent),
  );
export const pageWidth = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth);
