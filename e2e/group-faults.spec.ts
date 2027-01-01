// The list and the home page with no groups, some groups, and a database that does not answer.
import { expect } from "@playwright/test";
import { addDays, thaiToday } from "../lib/thai-date";
import { test } from "./faulty-app";
import { HOME_TITLE, heading, menu, pageWidth, tooSmall } from "./helpers";

const FAILED = "โหลดข้อมูลไม่สำเร็จ";
const group = (n: number, [people, capacity]: [number, number], extra: object = {}) => ({
  id: `00000000-0000-4000-8000-00000000000${n}`, name: `ก๊วนทดสอบ ${n}`, organizerId: "someone", date: addDays(thaiToday(), n),
  skill: null, fee: null, court: { id: 1, name: "สนามทดสอบ", district: "บางนา", address: "1 ถ.ทดสอบ", hidden: false },
  periods: [{ id: `p${n}`, starts: "19:00:00", ends: "24:00:00", courts: 2, capacity, people: [{ count: people }], mine: [], removed: [] }], ...extra,
});

test("AC-GS-006-4: no groups at all", async ({ page, app }) => {
  app.database.groups = [];
  await page.goto("/groups");
  await expect(page.getByRole("heading", { level: 2 })).toHaveText("ยังไม่มีก๊วนที่เปิดรับ เริ่มก๊วนแรกได้เลย");
  await expect(page.getByRole("link", { name: "สร้างก๊วน" })).toHaveCount(1);
  expect(await pageWidth(page)).toBeLessThanOrEqual(page.viewportSize()!.width);
  await page.getByRole("link", { name: "สร้างก๊วน" }).click();
  await expect(page).toHaveURL(/\/login\?for=create/);
});

test("the panda never covers the text at the top of the list, with and without groups", async ({ page, app }) => {
  for (const groups of [[], [group(1, [1, 9])]]) {
    app.database.groups = groups;
    await page.goto("/groups");
    await expect(page.locator(groups.length ? ".group-card" : ".no-groups")).toBeVisible();
    for (const width of [360, 375, 390, 414, 430, 640, 820, 1023, 1024, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      const covered = await page.locator(".groups-header").evaluate((header) => {
        const panda = header.querySelector(".peek")!.getBoundingClientRect();
        return [...header.querySelectorAll("h1, p")].filter((e) => {
          const text = document.createRange();
          text.selectNodeContents(e);
          return [...text.getClientRects()].some(
            (r) => r.right > panda.left && r.left < panda.right && r.bottom > panda.top && r.top < panda.bottom,
          );
        }).map((e) => e.textContent);
      });
      expect(covered, `${groups.length} groups at ${width}`).toEqual([]);
    }
  }
});

test("AC-CS-019-1: the home page shows two groups with room, and counts those with room only", async ({ page, app }) => {
  app.database.groups = [group(4, [1, 9]), group(1, [5, 5]), group(3, [3, 9]), group(2, [1, 4], { fee: 100 })];
  await page.goto("/");
  await expect(page.locator(".ticket h3")).toHaveText(["ก๊วนทดสอบ 2", "ก๊วนทดสอบ 3"]);
  // The courts near you are on the same page
  for (const name of ["สนามใกล้ฉัน", "ใช้ตำแหน่ง"]) await expect(page.getByRole("button", { name })).toBeVisible();
  await expect(page.locator(".ticket .places")).toHaveText(["19:00–24:00 น.ว่าง 3 ที่", "19:00–24:00 น.ว่าง 6 ที่"]);
  await expect(page.locator(".facts p")).toHaveText(["50 เขตในกรุงเทพฯ", "3 ก๊วนที่ยังมีที่ว่าง"]);
  await expect(page.locator(".ticket").first()).toHaveAttribute("href", "/groups/00000000-0000-4000-8000-000000000002");
  for (const width of [360, 820, 821, 1024, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    expect(await pageWidth(page), `${width}`).toBeLessThanOrEqual(width);
  }
  expect(await tooSmall(page)).toEqual([]);
  await page.getByRole("link", { name: "ดูก๊วนทั้งหมด" }).click();
  await expect(page.locator(".group-card")).toHaveCount(4); // the full one is in the list
});

test("AC-CS-019-4: without room anywhere, the home page has no groups and no number", async ({ page, app }) => {
  for (const groups of [[], [group(1, [5, 5])]]) {
    app.database.groups = groups;
    await page.goto("/", { waitUntil: "load" });
    await expect(page.getByRole("heading", { name: "สนามแนะนำในกรุงเทพฯ" })).toBeVisible();
    await expect(page.locator(".open-groups")).toHaveCount(0);
    await expect(page.getByText("ก๊วนที่ยังมีที่ว่าง")).toHaveCount(0);
  }
});

test("failed loading of the list and of a group can be tried again", async ({ page, app }) => {
  for (const path of ["/groups", "/groups/00000000-0000-4000-8000-000000000001"]) {
    app.database.groups = [group(1, [1, 5])];
    app.database.fails = true;
    await page.goto(path);
    await expect(heading(page, FAILED)).toBeVisible();
    await expect(page.getByText("secret detail")).toHaveCount(0);
    app.database.fails = false;
    await page.getByRole("button", { name: "ลองอีกครั้ง" }).click();
    await expect(page.getByRole("heading", { name: "ก๊วนทดสอบ 1" })).toBeVisible();
  }
});

test("failed loading of my groups can be tried again", async ({ page, app }) => {
  app.database.rows = [{ id: "me", display_name: "มายด์", username: null }];
  app.database.groups = [group(1, [1, 5], { organizerId: "me" })];
  await page.context().addCookies([{ name: "bos_session", value: "x", url: app.url }]);
  app.database.fails = true;
  await page.goto("/my-groups?tab=organized");
  await expect(heading(page, FAILED)).toBeVisible();
  await expect(page.getByText("secret detail")).toHaveCount(0);
  app.database.fails = false;
  await page.getByRole("button", { name: "ลองอีกครั้ง" }).click();
  await expect(page.getByRole("heading", { name: "ก๊วนทดสอบ 1" })).toBeVisible();
});

test("a slow list shows grey boxes first", async ({ page, app }) => {
  await page.goto("/courts");
  app.database.delay = 2500;
  await menu(page).getByRole("link", { name: "ก๊วน", exact: true }).click();
  await expect(page.getByTestId("skeleton")).toBeVisible();
  await expect(heading(page, "ก๊วนที่เปิดรับ")).toBeVisible();
});

test("the home page works without its groups, and can load them again", async ({ page, app }) => {
  app.database.groups = [group(1, [1, 5])];
  app.database.fails = true;
  await page.goto("/");
  const section = page.locator(".open-groups");
  await expect(section.getByText(FAILED)).toBeVisible();
  await expect(heading(page, HOME_TITLE)).toBeVisible();
  app.database.fails = false;
  await section.getByRole("button", { name: "ลองอีกครั้ง" }).click();
  await expect(page.locator(".ticket")).toHaveCount(1);
});

test("code in the name of a group does no harm", async ({ page, app }) => {
  const bad = `<img src=x onerror="document.title='hacked'">`;
  app.database.groups = [group(1, [1, 5], { name: bad })];
  for (const path of ["/groups", "/"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { name: bad })).toBeVisible();
    expect(await page.title()).not.toBe("hacked");
  }
});
