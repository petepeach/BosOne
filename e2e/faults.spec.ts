import { expect } from "@playwright/test";
import { row, test } from "./faulty-app";
import { HOME_TITLE, heading, isComputer, menu, pageWidth, tooSmall } from "./helpers";

const FAILED = "โหลดข้อมูลไม่สำเร็จ";

test("a slow page shows grey boxes, then the courts", async ({ page, app }) => {
  await page.goto("/");
  app.database.delay = 2500;
  await page.getByRole("link", { name: "ดูสนามทั้งหมด" }).click();
  await expect(page.getByTestId("skeleton")).toBeVisible();
  await expect(menu(page).getByRole("link", { name: "สนาม", exact: true })).toBeVisible();
  await expect(heading(page, "ค้นหาสนาม")).toBeVisible();
  await expect(page.getByTestId("skeleton")).toBeHidden();
});

test("a slow court shows grey boxes at once, then its details", async ({ page, app }) => {
  await page.goto("/courts");
  await expect(page.getByText("สนามทดสอบ 1")).toBeVisible();
  app.database.delay = 2500;
  await page.getByRole("link", { name: "สนามทดสอบ 1" }).click();
  await expect(page.getByTestId("skeleton")).toBeVisible({ timeout: 2000 });
  await expect(heading(page, "สนามทดสอบ 1")).toBeVisible();
  await expect(page.getByTestId("skeleton")).toBeHidden();
});

test("a court that fails to load can be tried again", async ({ page, app }) => {
  app.database.fails = true;
  await page.goto("/courts/1");
  await expect(heading(page, FAILED)).toBeVisible();
  await expect(page.getByText("secret detail")).toHaveCount(0);
  app.database.fails = false;
  await page.getByRole("button", { name: "ลองอีกครั้ง" }).click();
  await expect(heading(page, "สนามทดสอบ 1")).toBeVisible();
});

test("failed loading can be tried again until it works", async ({ page, app }) => {
  app.database.fails = true;
  await page.goto("/courts");
  await expect(heading(page, FAILED)).toBeVisible();
  await expect(page.getByText("secret detail")).toHaveCount(0);
  const again = page.getByRole("button", { name: "ลองอีกครั้ง" });
  const answered = page.waitForResponse((r) => r.url().includes("/courts"));
  await again.click();
  await answered;
  await expect(heading(page, FAILED)).toBeVisible();

  app.database.fails = false;
  await again.click();
  await expect(heading(page, "ค้นหาสนาม")).toBeVisible();
  await expect(page.getByText("สนามทดสอบ 1")).toBeVisible();
});

test("the menu leads out of failed loading, on the same address and from a district", async ({ page, app }) => {
  for (const path of ["/courts", "/courts?district=" + encodeURIComponent("สาทร")]) {
    app.database.fails = true;
    await page.goto(path);
    await expect(heading(page, FAILED)).toBeVisible();
    app.database.fails = false;
    await menu(page).getByRole("link", { name: "สนาม" }).click();
    await expect(page).toHaveURL(/\/courts$/);
    await expect(page.getByRole("heading", { name: "พบ 2 สนามในกรุงเทพฯ" })).toBeVisible();
    await expect(heading(page, FAILED)).toHaveCount(0);
  }
});

test("Back leaves failed loading", async ({ page, app }) => {
  await page.goto("/");
  await expect(page.getByRole("link", { name: "ดูสนามทั้งหมด" })).toBeVisible();
  app.database.fails = true;
  await page.getByRole("link", { name: "ดูสนามทั้งหมด" }).click();
  await expect(heading(page, FAILED)).toBeVisible();
  await page.goBack();
  await expect(heading(page, HOME_TITLE)).toBeVisible();
});

test("the failed page fits every size", async ({ page, app }) => {
  app.database.fails = true;
  for (const width of [360, 820, 821, 1023, 1024, 1280]) {
    await page.setViewportSize({ width, height: 740 });
    await page.goto("/courts");
    await expect(heading(page, FAILED)).toBeVisible();
    expect(await pageWidth(page), `width ${width}`).toBeLessThanOrEqual(width);
    expect(await tooSmall(page), `width ${width}`).toEqual([]);
  }
});

test("the home page works without its courts, and can load them again", async ({ page, app }) => {
  app.database.fails = true;
  await page.goto("/");
  await expect(page.getByRole("heading", { name: FAILED })).toBeVisible();
  await expect(heading(page, HOME_TITLE)).toBeVisible();
  await expect(page.getByRole("heading", { name: "บริการของ BOS" })).toBeVisible();
  app.database.fails = false;
  await page.locator(".recommended").getByRole("button", { name: "ลองอีกครั้ง" }).click();
  await expect(page.getByRole("heading", { name: "สนามแนะนำในกรุงเทพฯ" })).toBeVisible();
  await expect(page.getByRole("heading", { name: FAILED })).toHaveCount(0);
});

test("LINE cannot be reached because the login service is down", async ({ page, app }) => {
  app.database.fails = true;
  await page.goto("/login?next=/account");
  await page.getByRole("link", { name: "เข้าสู่ระบบด้วย LINE" }).click();
  await expect(page.locator(".note")).toHaveText("เข้าสู่ระบบไม่สำเร็จ ลองอีกครั้งหรือใช้วิธีอื่น");
  await expect(page).toHaveURL("/login?failed=1&next=%2Faccount");
});

test("no courts at all", async ({ page, app }) => {
  app.database.rows = [];
  await page.goto("/courts");
  await expect(page.getByRole("heading", { name: "ยังไม่มีสนาม", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "ดูทุกเขต" })).toHaveCount(0);

  await page.goto("/", { waitUntil: "load" });
  await expect(page.getByTestId("skeleton")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "สนามแนะนำในกรุงเทพฯ" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "บริการของ BOS" })).toBeVisible();
  await expect(page.getByRole("link", { name: "บางนา", exact: true })).toHaveCount(1);
});

test("one court alone on the home page is shown open", async ({ page, app }) => {
  app.database.rows = [row(1, { price: null, openingHours: null })];
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "สนามทดสอบ 1" })).toBeVisible();
  await expect(page.getByText("ราคา: ไม่มีข้อมูล")).toBeVisible();
});

test("a price for each time is easy to read on the home page, also with six times and a long name", async ({ page, app }) => {
  const price = ["จ.-ศ.", "ส.-อา."].flatMap((days) => ["09:00–12:00", "12:00–17:00", "17:00–23:00"].map((time) => `1200–1500 (${days} ${time})`)).join(", ");
  app.database.rows = [
    row(1, { name: "สนามทดสอบชื่อยาวมากสำหรับดูว่าข้อความยังอยู่ครบ", price, openingHours: "จ.-ศ. 10:00–23:00, ส.-อา. 09:00–22:00", checkedOn: "2026-12-09" }),
    ...[2, 3, 4, 5].map((id) => row(id, { district: ["สาทร", "ดุสิต", "วัฒนา", "พระนคร"][id - 2] })),
  ];
  await page.goto("/");
  const panel = page.locator('.panel[data-open="true"]');
  await expect(panel.locator("li")).toHaveCount(6);
  await expect(panel.locator("li").last()).toHaveText("ส.-อา. 17:00–23:00 1200–1500");
  await expect.poll(async () => {
    const [whole, info] = await Promise.all([panel, panel.locator(".panel-info")].map(async (part) => (await part.boundingBox())!));
    return info.y >= whole.y && info.y + info.height <= whole.y + whole.height;
  }).toBe(true);
  expect(await pageWidth(page)).toBeLessThanOrEqual(page.viewportSize()!.width);
});

test("a court without price, hours, phone and position looks complete on every page", async ({ page, app }) => {
  app.database.rows = [row(1, { price: null, openingHours: null, phone: null })];
  for (const [path, missing] of [["/", 2], ["/courts", 2], ["/courts/1", 3]] as const) {
    await page.goto(path);
    await expect(page.getByRole("heading", { name: "สนามทดสอบ 1" })).toBeVisible();
    await expect(page.getByRole("main").getByText("ไม่มีข้อมูล")).toHaveCount(missing);
    expect(await pageWidth(page)).toBeLessThanOrEqual(page.viewportSize()!.width);
    expect(await page.getByRole("main").innerText()).not.toMatch(/null|undefined|NaN/);
  }
  await expect(page.getByRole("button", { name: "เปิดแผนที่" })).toBeDisabled();
  await expect(page.locator(".contact").locator("a, button")).toHaveCount(1);
});

test("more courts than the database sends at once are all shown", async ({ page, app }) => {
  test.skip(isComputer(page), "the same on every size");
  app.database.rows = Array.from({ length: 1203 }, (_, i) => row(i + 1));
  await page.goto("/courts");
  await expect(page.getByRole("heading", { name: "พบ 1203 สนามในกรุงเทพฯ" })).toBeVisible();
  await expect(page.locator(".court")).toHaveCount(10);
  // As if "show more" was pressed until the end
  await page.evaluate(() => window.history.replaceState({ ...window.history.state, shown: 1210 }, ""));
  await page.reload();
  await expect(page.locator(".court")).toHaveCount(1203);
});

test("code or very long words in court details do no harm", async ({ page, app }) => {
  const bad = `<img src=x onerror="document.title='hacked'">`;
  app.database.rows = [row(1, { name: bad, address: "ก".repeat(200), price: "9".repeat(60) }), row(2, { name: "A".repeat(150) })];
  for (const path of ["/courts", "/", "/courts/1"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { name: bad })).toBeVisible();
    expect(await page.title()).not.toBe("hacked");
    expect(await pageWidth(page)).toBeLessThanOrEqual(page.viewportSize()!.width);
  }
});
