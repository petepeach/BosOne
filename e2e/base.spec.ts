import { expect, test, type Page } from "@playwright/test";

const PAGES = ["/", "/courts", "/no-such-page"];
const heading = (page: Page, name: string) => page.getByRole("heading", { level: 1, name });
const menu = (page: Page) => page.getByRole("navigation", { name: "เมนูหลัก" });
const isComputer = (page: Page) => page.viewportSize()!.width >= 1024;

test("a wrong link shows the missing page and leads back home", async ({ page }) => {
  const response = await page.goto("/no-such-page");
  expect(response!.status()).toBe(404);
  await expect(heading(page, "ไม่พบหน้านี้")).toBeVisible();
  await expect(page).toHaveTitle("BOS: ไม่พบหน้านี้");
  await page.getByRole("link", { name: "กลับหน้าแรก" }).click();
  await expect(page).toHaveURL("/");
  await expect(heading(page, "ค้นหาสนามแบดมินตัน")).toBeVisible();
});

test("a wrong link below a real page also shows the missing page", async ({ page }) => {
  const response = await page.goto("/courts/%E0%B8%81%3Cscript%3E");
  expect(response!.status()).toBe(404);
  await expect(heading(page, "ไม่พบหน้านี้")).toBeVisible();
});

test("a slow page shows grey boxes, then the content", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "ลองโหลดช้า" }).click();
  await expect(page.getByTestId("skeleton")).toBeVisible();
  await expect(menu(page).getByRole("link", { name: "สนาม", exact: true })).toBeVisible();
  await expect(heading(page, "ค้นหาสนาม")).toBeVisible({ timeout: 8000 });
  await expect(page.getByTestId("skeleton")).toBeHidden();
});

test("failed loading can be tried again until it works", async ({ page }) => {
  // Open a page first, so a slow browser start does not use up the time in which loading fails.
  await page.goto("/");
  const failUntil = Date.now() + 8000;
  await page.goto(`/courts?failUntil=${failUntil}`);
  await expect(heading(page, "โหลดข้อมูลไม่สำเร็จ")).toBeVisible();
  await expect(page.getByText("Demo:")).toHaveCount(0);
  const again = page.getByRole("button", { name: "ลองอีกครั้ง" });

  const answered = page.waitForResponse((r) => r.url().includes("/courts"));
  await again.click();
  await answered;
  await expect(heading(page, "โหลดข้อมูลไม่สำเร็จ")).toBeVisible();

  await page.waitForTimeout(Math.max(0, failUntil - Date.now()) + 200);
  await again.click();
  await expect(heading(page, "ค้นหาสนาม")).toBeVisible();
});

const FAILED = "โหลดข้อมูลไม่สำเร็จ";
const FAIL_FOREVER = "/courts?failUntil=9999999999999";

test("the menu leads out of failed loading", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "ลองโหลดไม่สำเร็จ" }).click();
  await expect(heading(page, FAILED)).toBeVisible();
  await menu(page).getByRole("link", { name: "สนาม" }).click();
  await expect(page).toHaveURL("/courts");
  await expect(heading(page, "ค้นหาสนาม")).toBeVisible();
  await expect(heading(page, FAILED)).toHaveCount(0);
});

test("a new address on the same page replaces the error, even when it fails too", async ({ page }) => {
  await page.goto(FAIL_FOREVER);
  await expect(heading(page, FAILED)).toBeVisible();
  const go = (href: string) =>
    page.evaluate((to) => (window as unknown as { next: { router: { push(h: string): void } } }).next.router.push(to), href);
  await go(FAIL_FOREVER + "0");
  await expect(page).toHaveURL(FAIL_FOREVER + "0");
  await expect(heading(page, FAILED)).toBeVisible();
  await go("/courts?other=1");
  await expect(heading(page, "ค้นหาสนาม")).toBeVisible();
});

test("Back leaves failed loading", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "ลองโหลดไม่สำเร็จ" }).click();
  await expect(heading(page, FAILED)).toBeVisible();
  await page.goBack();
  await expect(heading(page, "ค้นหาสนามแบดมินตัน")).toBeVisible();
});

test("strange values in the address do not break the page", async ({ page }) => {
  await page.goto("/courts?failUntil=abc&failUntil=1&demo=%00");
  await expect(heading(page, "ค้นหาสนาม")).toBeVisible();
});

test("dates use the Buddhist year and Thai time", async ({ page }) => {
  await page.goto("/courts");
  await expect(page.getByText(/^โหลดเมื่อ \d{1,2} \S+ 25\d\d เวลา ([01]\d|2[0-3]):[0-5]\d น\.$/)).toBeVisible();
});

test("the menu is at the bottom on a phone and on the left on a computer", async ({ page }) => {
  await page.goto("/courts");
  await expect(menu(page)).toHaveCount(1);
  const box = (await menu(page).boundingBox())!;
  const { width, height } = page.viewportSize()!;
  if (isComputer(page)) {
    expect(box.x).toBeLessThan(20);
    expect(box.width).toBeCloseTo(92, 0);
    expect(box.height).toBeGreaterThan(height * 0.9);
  } else {
    expect(box.y).toBeGreaterThan(height * 0.8);
    expect(box.x + box.width / 2).toBeCloseTo(width / 2, 0);
  }
  await expect(menu(page).getByRole("link", { name: "สนาม", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(menu(page).getByRole("link", { name: "บัญชี", exact: true })).toBeVisible();
  for (const hidden of ["ก๊วน", "ก๊วนของฉัน"]) {
    await expect(menu(page).getByRole("link", { name: hidden, exact: true })).toHaveCount(0);
  }
});

test("people can go home from the courts page and back", async ({ page }) => {
  await page.goto("/courts");
  await page.getByRole("link", { name: "BOS หน้าแรก" }).click();
  await expect(page).toHaveURL("/");
  if (!isComputer(page)) await page.getByRole("button", { name: "เปิดเมนู" }).click();
  await menu(page).getByRole("link", { name: "สนาม" }).click();
  await expect(page).toHaveURL("/courts");
});

test("every size fits without scrolling sideways, and changes layout at 1024 px", async ({ page }) => {
  for (const width of [360, 390, 768, 820, 821, 1023, 1024, 1280, 1440]) {
    await page.setViewportSize({ width, height: 740 });
    for (const path of [...PAGES, "/courts?failUntil=9999999999999"]) {
      await page.goto(path);
      const at = `${path} at ${width}`;
      await expect(page.getByRole("heading", { level: 1 }), at).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth), at).toBeLessThanOrEqual(width);
      const small = await page.locator("a:visible, button:visible").evaluateAll((all) =>
        all.filter((e) => e.getBoundingClientRect().height < 44 || e.getBoundingClientRect().width < 44).map((e) => e.textContent),
      );
      expect(small, `${at}: too small to press`).toEqual([]);
      if (path !== "/") {
        await expect(page.locator(width >= 1024 ? ".rail" : ".bottom-menu"), at).toBeVisible();
        await expect(page.locator(width >= 1024 ? ".bottom-menu" : ".rail"), at).toBeHidden();
      }
    }
  }
});

test("everything can be reached and pressed with the keyboard", async ({ page, browserName }) => {
  // Safari reaches links with Option+Tab unless the person changes its settings.
  const next = browserName === "webkit" ? "Alt+Tab" : "Tab";
  for (const path of PAGES) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const controls = page.locator("a:visible, button:visible");
    const count = await controls.count();
    for (let i = 0; i < count; i++) {
      await page.keyboard.press(next);
      await expect(controls.nth(i), `${path} control ${i}`).toBeFocused();
      const outline = await controls.nth(i).evaluate((e) => getComputedStyle(e).outlineStyle);
      expect(outline, `${path} control ${i} shows focus`).toBe("solid");
    }
  }
  await page.keyboard.press("Shift+" + next);
  await page.getByRole("link", { name: "กลับหน้าแรก" }).focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL("/");
});

test("pages load without browser errors", async ({ page }) => {
  const problems: string[] = [];
  page.on("pageerror", (e) => problems.push(e.message));
  page.on("console", (m) => m.type() === "error" && problems.push(m.text()));
  for (const path of ["/", "/courts"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  }
  expect(problems).toEqual([]);
});
