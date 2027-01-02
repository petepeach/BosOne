import { expect, type Page } from "@playwright/test";
import { row, test } from "./faulty-app";
import { pageWidth, tooSmall } from "./helpers";

const HERE = { latitude: 13.7572, longitude: 100.64 };
const two = (n: number) => String(n).padStart(2, "0");
// 34 courts: 23 in บางนา and 11 in สาทร. By name they go 01, 02, ..., and by distance the other way round. Court 34 has no position.
const rows = Array.from({ length: 34 }, (_, i) =>
  row(i + 1, {
    name: `สนาม ${two(i + 1)}`,
    district: i < 23 ? "บางนา" : "สาทร",
    ...(i < 33 && { latitude: 14.2 - i / 100, longitude: 100.64 }),
  }),
);
const from = (first: number, last: number) => {
  const way = first < last ? 1 : -1;
  return Array.from({ length: Math.abs(last - first) + 1 }, (_, i) => `สนาม ${two(first + i * way)}`);
};

const names = (page: Page) => page.locator(".court h3");
const title = (page: Page, name: string) => page.getByRole("heading", { level: 2, name, exact: true });
const more = (page: Page) => page.getByRole("button", { name: "ดูเพิ่มอีก 10 สนาม", exact: true });
const nearMe = (page: Page) => page.getByRole("button", { name: "ใกล้ฉัน", exact: true });
const spoken = (page: Page) => page.locator(".show-more [role=status]");
const scrolled = (page: Page) => page.evaluate(() => Math.round(window.scrollY));
async function choose(page: Page, district: string) {
  await page.getByRole("button", { name: "เลือกเขต" }).click();
  await page.locator(".picker-list > button").filter({ has: page.locator("b", { hasText: new RegExp(`^${district}$`) }) }).click();
}

test.use({ permissions: ["geolocation"], geolocation: HERE });
test.beforeEach(({ app }) => void (app.database.rows = rows));

test("AC1 and AC3: ten courts first, then ten more each time, in order, with the number of all courts", async ({ page }) => {
  await page.goto("/courts");
  for (const count of [10, 20, 30]) {
    await expect(names(page)).toHaveText(from(1, count));
    await expect(title(page, "พบ 34 สนามในกรุงเทพฯ")).toBeVisible();
    await more(page).click();
  }
  await expect(names(page)).toHaveText(from(1, 34));
  await expect(title(page, "พบ 34 สนามในกรุงเทพฯ")).toBeVisible();
  await expect(more(page)).toHaveCount(0);
});

test("AC1: the page stays where it is when courts are added", async ({ page }) => {
  await page.goto("/courts");
  for (let press = 0; press < 3; press++) {
    await more(page).scrollIntoViewIfNeeded();
    const last = names(page).last();
    const name = (await last.textContent())!;
    const before = [await scrolled(page), (await last.boundingBox())!.y];
    await more(page).click();
    await expect(names(page)).not.toHaveCount((press + 1) * 10);
    await page.waitForTimeout(300); // time for a jump that should not come
    expect([await scrolled(page), (await names(page).filter({ hasText: name }).boundingBox())!.y]).toEqual(before);
  }
});

test("AC2: no button for ten courts or fewer", async ({ page, app }) => {
  for (const count of [10, 1]) {
    app.database.rows = rows.slice(0, count);
    await page.goto("/courts");
    await expect(names(page)).toHaveCount(count);
    await expect(page.locator(".show-more")).toHaveCount(0);
  }
  app.database.rows = rows.slice(0, 11);
  await page.goto("/courts");
  await expect(names(page)).toHaveCount(10);
  await more(page).click();
  await expect(names(page)).toHaveCount(11);
  await expect(more(page)).toHaveCount(0);
});

test("AC3 and AC4: another district or near me starts at its own first ten", async ({ page }) => {
  await page.goto("/courts");
  await more(page).click();
  await expect(names(page)).toHaveCount(20);

  await choose(page, "บางนา");
  await expect(names(page)).toHaveText(from(1, 10));
  await expect(title(page, "พบ 23 สนามในเขตบางนา")).toBeVisible();
  await more(page).click();
  await more(page).click();
  await expect(names(page)).toHaveText(from(1, 23));
  await expect(more(page)).toHaveCount(0);

  // The nearest of all courts, not of the ten that were shown
  await nearMe(page).click();
  await expect(names(page)).toHaveText(from(33, 24));
  await expect(title(page, "พบ 33 สนาม เรียงจากใกล้ไปไกล")).toBeVisible();
  await more(page).click();
  await expect(names(page)).toHaveText(from(33, 14));
  await nearMe(page).click();
  await expect(names(page)).toHaveText(from(33, 24));
  await more(page).click();

  await choose(page, "ทุกเขต"); // the same address, another order
  await expect(names(page)).toHaveText(from(1, 10));
  await expect(title(page, "พบ 34 สนามในกรุงเทพฯ")).toBeVisible();
  await more(page).click();
  await nearMe(page).click();
  await expect(names(page)).toHaveText(from(33, 24));
});

test("AC4: the position is not sent or kept when more courts are shown", async ({ page, context }) => {
  const sent: string[] = [];
  page.on("request", (r) => sent.push(r.url() + JSON.stringify(r.headers()) + (r.postData() ?? "")));
  // Next.js fetches the pages of the menu ahead. Wait until it is done, or those would count as requests of the button.
  await page.goto("/courts", { waitUntil: "networkidle" });
  await nearMe(page).click();
  await expect(names(page)).toHaveText(from(33, 24));
  const before = sent.length;
  await more(page).click();
  await expect(names(page)).toHaveCount(20);
  expect(sent.slice(before).filter((url) => !/\.svg/.test(url)), "more courts need nothing from the server").toEqual([]);
  const saved = await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }, location.href, history.state]));
  for (const text of [...sent, saved, JSON.stringify(await context.cookies())]) expect(text).not.toContain("13.757");
});

for (const way of ["the page's own button", "the browser"]) {
  test(`AC5: back from a court with ${way}: as many courts, at the same place`, async ({ page }) => {
    for (const [path, count] of [["/courts", 30], ["/courts?district=" + encodeURIComponent("บางนา"), 20]] as const) {
      await page.goto(path);
      for (let shown = 10; shown < count; shown += 10) await more(page).click();
      const court = page.getByRole("link", { name: `สนาม ${two(count - 4)}` });
      await court.scrollIntoViewIfNeeded();
      const before = await scrolled(page);
      expect(before).toBeGreaterThan(500);
      await court.click();
      await expect(page.getByRole("heading", { level: 1, name: `สนาม ${two(count - 4)}` })).toBeVisible();
      if (way === "the browser") await page.goBack();
      else await page.getByRole("link", { name: "กลับ", exact: true }).click();
      await expect(names(page)).toHaveText(from(1, count));
      await expect.poll(async () => Math.abs((await scrolled(page)) - before)).toBeLessThanOrEqual(2);
    }
  });
}

test("AC5: Back to another district and a reload keep the number, and the menu starts anew", async ({ page }) => {
  await page.goto("/courts");
  await more(page).click();
  await more(page).click();
  await choose(page, "สาทร");
  await expect(names(page)).toHaveText(from(24, 33));
  await page.goBack();
  await expect(names(page)).toHaveText(from(1, 30));
  await page.goForward();
  await expect(names(page)).toHaveText(from(24, 33));
  await page.goBack();
  await expect(names(page)).toHaveText(from(1, 30));
  await page.reload();
  await expect(names(page)).toHaveText(from(1, 30));
  await page.getByRole("link", { name: "สนาม 02" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "สนาม 02" })).toBeVisible();
  await page.getByRole("navigation", { name: "เมนูหลัก" }).getByRole("link", { name: "สนาม", exact: true }).click();
  await expect(names(page)).toHaveText(from(1, 10));
});

test("AC5: back from a court after near me: as many courts, by name again because the position is not kept", async ({ page }) => {
  await page.goto("/courts");
  await nearMe(page).click();
  await expect(names(page)).toHaveText(from(33, 24));
  await more(page).click();
  await page.getByRole("link", { name: "สนาม 15" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "สนาม 15" })).toBeVisible();
  await page.goBack();
  await expect(names(page)).toHaveText(from(1, 20));
  await expect(page.locator(".court .km")).toHaveCount(0);
});

test("AC6: with a keyboard, and read out by a screen reader", async ({ page }) => {
  await page.goto("/courts");
  await expect(spoken(page)).toHaveText("");
  for (const [key, count] of [["Enter", 20], ["Space", 30], ["Enter", 34]] as const) {
    await more(page).focus();
    await page.keyboard.press(key);
    await expect(names(page)).toHaveCount(count);
    await expect(spoken(page)).toHaveText(`แสดง ${count} จาก 34 สนาม`);
    const first = page.getByRole("link", { name: `สนาม ${two(Math.ceil(count / 10) * 10 - 9)}` });
    await expect(first).toBeFocused();
    await expect(first).toBeInViewport();
  }
  await expect(more(page)).toHaveCount(0);
});

test("a finger or mouse leaves no ring around a court", async ({ page }) => {
  await page.goto("/courts");
  await more(page).click();
  await expect(names(page)).toHaveCount(20);
  expect(await page.locator(".court:has(a:focus-visible)").count()).toBe(0);
});

test("AC7: the button fits every size", async ({ page }) => {
  for (const width of [360, 820, 1024, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/courts");
    await expect(more(page)).toBeVisible();
    expect(await pageWidth(page), `${width}`).toBeLessThanOrEqual(width);
    expect(await tooSmall(page), `${width}`).toEqual([]);
  }
});
