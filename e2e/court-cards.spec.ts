import { expect, type Page } from "@playwright/test";
import { priceTimes } from "../lib/court-price";
import { row, test } from "./faulty-app";
import { pageWidth } from "./helpers";

const WORDS = "180 (ก่อน 17:00), 220 (หลัง 17:00) ";
const PRICES = {
  none: null,
  short: "200",
  range: "150-200",
  times: WORDS.trim(),
  days: "180 (จ.-ศ. 09:00–17:00), 220 (จ.-ศ. 17:00–23:00), 1200–1500 (ส.-อา. 09:00–23:00)",
  old: "เริ่มต้น 180 บาท โทรถามราคาช่วงเย็น",
  words200: WORDS.repeat(6).slice(0, 199) + ".",
  unbroken200: "1234567890".repeat(20),
};
const rows = Object.entries(PRICES).map(([name, price], index) => row(index + 1, { name: `ราคา ${name}`, price }));

/** The cards are in the page a moment before they show, and have no size until then. */
async function openCards(page: Page) {
  await page.goto("/courts");
  await expect(page.locator(".court")).toHaveCount(rows.length);
  await expect(page.locator(".court").last()).toBeVisible();
}

test.beforeEach(({ app }) => void (app.database.rows = rows));

for (const width of [821, 1024, 1280, 1440]) {
  test(`the line before the price is at the same place on every card, at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await openCards(page);
    const boxes = await page.locator(".court-price").evaluateAll((all) =>
      all.map((e) => e.getBoundingClientRect()).map(({ left, width }) => `${left.toFixed(1)}, ${width.toFixed(1)}`),
    );
    expect(new Set(boxes).size, boxes.join(" | ")).toBe(1);
  });
}

for (const width of [320, 360, 820, 821, 1024, 1280, 1440]) {
  test(`every price is there in full and covers nothing, at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await openCards(page);
    expect(await pageWidth(page)).toBeLessThanOrEqual(width);
    for (const [name, price] of Object.entries(PRICES)) {
      const card = page.locator(".court").filter({ hasText: `ราคา ${name}` }).first();
      const times = priceTimes(price);
      if (times) await expect(card.locator(".court-price li")).toHaveText(times.map((time) => `${time.when} ${time.price}`));
      else await expect(card.locator(".court-price")).toContainText(price ?? "ราคา: ไม่มีข้อมูล");
    }
    const problems = await page.locator(".court").evaluateAll((cards) =>
      cards.flatMap((card) => {
        const lines = (e: Element) => {
          const range = document.createRange();
          range.selectNodeContents(e);
          return range.getBoundingClientRect(); // around the letters, also those that leave their box
        };
        const price = card.querySelector(".court-price")!;
        const box = price.getBoundingClientRect();
        const text = lines(price);
        const other = card.querySelector(".court-text")!.getBoundingClientRect();
        const title = card.querySelector("h3")!.textContent;
        const found: string[] = [];
        if (text.left < box.left || text.right > box.right || text.top < box.top || text.bottom > box.bottom) found.push(`${title}: leaves its box`);
        if (text.left < other.right - 1 && text.right > other.left && text.top < other.bottom - 1 && text.bottom > other.top) found.push(`${title}: covers the text`);
        const parts = [...price.children].map(lines);
        if (parts.length === 2 && parts[0].bottom > parts[1].top + 8 && parts[0].right > parts[1].left + 1) found.push(`${title}: covers "baht per hour"`);
        return found;
      }),
    );
    expect(problems).toEqual([]);
    const oneLine = page.locator(".court").filter({ hasText: "ราคา range" }).locator("b");
    expect(await oneLine.evaluate((e) => e.getBoundingClientRect().height)).toBeLessThan(45);
  });
}
