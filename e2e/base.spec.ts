import { expect, test } from "@playwright/test";
import { HOME_TITLE, controls, heading, isComputer, menu, pageWidth, tooSmall } from "./helpers";

const PAGES = ["/", "/courts", "/courts/1", "/courts/6", "/no-such-page"];

test("a wrong link shows the missing page and leads back home", async ({ page }) => {
  const response = await page.goto("/no-such-page");
  expect(response!.status()).toBe(404);
  await expect(heading(page, "ไม่พบหน้านี้")).toBeVisible();
  await expect(page).toHaveTitle("BOS: ไม่พบหน้านี้");
  await page.getByRole("link", { name: "กลับหน้าแรก" }).click();
  await expect(page).toHaveURL("/");
  await expect(heading(page, HOME_TITLE)).toBeVisible();
});

test("a wrong link below a real page also shows the missing page", async ({ page }) => {
  const response = await page.goto("/courts/%E0%B8%81%3Cscript%3E");
  expect(response!.status()).toBe(404);
  await expect(heading(page, "ไม่พบหน้านี้")).toBeVisible();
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
  await expect(menu(page).getByRole("link", { name: "ก๊วน", exact: true })).toBeVisible();
  await expect(menu(page).getByRole("link", { name: "ก๊วนของฉัน", exact: true })).toBeVisible();
});

test("people can go home from the courts page and back", async ({ page }) => {
  await page.goto("/courts");
  await page.getByRole("link", { name: "BOS หน้าแรก" }).click();
  await expect(page).toHaveURL("/");
  if (!isComputer(page)) await page.getByRole("button", { name: "เปิดเมนู" }).click();
  await menu(page).getByRole("link", { name: "สนาม" }).click();
  await expect(page).toHaveURL("/courts");
});

// One test for each size and page, so they run side by side and a slow computer does not use up the time.
for (const width of [360, 390, 768, 820, 821, 1023, 1024, 1280, 1440]) {
  test(`pages fit without scrolling sideways, with the right menu, at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 740 });
    for (const path of PAGES) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 }), path).toBeVisible();
      expect(await pageWidth(page), path).toBeLessThanOrEqual(width);
      expect(await tooSmall(page), `${path}: too small to press`).toEqual([]);
      if (path !== "/") {
        await expect(page.locator(width >= 1024 ? ".rail" : ".bottom-menu"), path).toBeVisible();
        await expect(page.locator(width >= 1024 ? ".bottom-menu" : ".rail"), path).toBeHidden();
      }
    }
  });
}

for (const path of PAGES) {
  test(`everything on ${path} can be reached with the keyboard`, async ({ page, browserName }) => {
    // Safari reaches links with Option+Tab unless the person changes its settings.
    const next = browserName === "webkit" ? "Alt+Tab" : "Tab";
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    if (path === "/") await expect(page.locator(".panel").first()).toBeVisible();
    // The groups arrive a little after the page, above its last buttons. A template holds their place until then.
    await expect(page.locator("main template")).toHaveCount(0);
    // Taken before the first press: a button may hide once the page has scrolled past it.
    const all = await controls(page).elementHandles();
    expect(all.length).toBeGreaterThan(0);
    for (const [i, control] of all.entries()) {
      await page.keyboard.press(next);
      expect(await control.evaluate((e) => e === document.activeElement), `control ${i} has focus`).toBe(true);
      const outline = await control.evaluate((e) => getComputedStyle(e as Element).outlineStyle);
      expect(outline, `control ${i} shows focus`).toBe("solid");
    }
  });
}

test("a link can be pressed with the keyboard", async ({ page }) => {
  await page.goto("/no-such-page");
  await page.getByRole("link", { name: "กลับหน้าแรก" }).focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL("/");
});

test("pages load without browser errors", async ({ page }) => {
  const problems: string[] = [];
  page.on("pageerror", (e) => problems.push(e.message));
  page.on("console", (m) => m.type() === "error" && problems.push(m.text()));
  for (const path of ["/", "/courts", "/courts/1"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  }
  expect(problems).toEqual([]);
});
