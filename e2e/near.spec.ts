import { expect, test, type Page } from "@playwright/test";
import { row, test as faultyTest } from "./faulty-app";
import { controls, pageWidth, tooSmall } from "./helpers";

// 0.8 km from the nearest made-up court in supabase/seed.sql. The hidden court is even nearer.
const HERE = { latitude: 13.7572, longitude: 100.64 };
const BY_DISTANCE = [
  ["คอร์ทสมมติ หัวหมาก", "ประมาณ 0.8 กม."],
  ["บ้านแบดริมคลอง", "ประมาณ 1.1 กม."],
  ["สนามแบดลูกขนไก่ทอง", "ประมาณ 1.4 กม."],
  ["สนามตัวอย่างลาดพร้าว", "ประมาณ 8.7 กม."],
  ["คอร์ทตัวอย่างบางนา", "ประมาณ 10.9 กม."],
];
const NAMES = BY_DISTANCE.map(([name]) => name);
const KM = BY_DISTANCE.map(([, km]) => km);
const NOT_ALLOWED = "เว็บยังใช้ตำแหน่งของคุณไม่ได้ เลือกเขตเพื่อค้นหาแทน หรือเปิดสิทธิ์ตำแหน่งในเบราว์เซอร์";
const NOT_FOUND = "หาตำแหน่งไม่พบ ลองอีกครั้งหรือเลือกเขต";
const NO_DISTANCES = "ยังไม่มีสนามที่บอกระยะทางได้ เลือกเขตเพื่อค้นหาแทน";
const ROUGH = "ตำแหน่งของคุณอาจไม่ตรง ระยะทางจึงอาจคลาดเคลื่อน ลองเลือกเขตแทนได้";
const STRAIGHT = "ระยะทางเป็นเส้นตรง ไม่ใช่ระยะขับรถ";

const nearMe = (page: Page) => page.getByRole("button", { name: "ใกล้ฉัน", exact: true });
const finding = (page: Page) => page.getByRole("button", { name: /กำลังหา\s*ตำแหน่ง/ });
const title = (page: Page, name: string) => page.getByRole("heading", { level: 2, name, exact: true });
const names = (page: Page) => page.locator(".court h3");
const field = (page: Page) => page.getByRole("button", { name: "เลือกเขต" });
const panels = (page: Page) => page.locator(".panel-info h3");
async function choose(page: Page, district: string) {
  await field(page).click();
  await page.locator(".picker-list > button").filter({ has: page.locator("b", { hasText: new RegExp(`^${district}$`) }) }).click();
}

type Reply = { code: number } | { latitude: number; longitude: number; accuracy?: number } | "wait";
/** Plays the browser's part. "wait" means no reply until the test calls window.reply(). */
async function browserSays(page: Page, reply: Reply, permission = "prompt") {
  await page.addInitScript(({ reply, permission }) => {
    const w = window as unknown as { asked: number; nextReply: unknown; reply: (r: unknown) => void };
    w.asked = 0;
    w.nextReply = reply;
    navigator.permissions.query = async () => ({ state: permission }) as PermissionStatus;
    navigator.geolocation.getCurrentPosition = (ok, fail) => {
      w.asked++;
      const answer = (r: unknown) => {
        const { code } = r as { code?: number };
        if (code) fail?.({ code } as GeolocationPositionError);
        else ok({ coords: { accuracy: 20, ...(r as object) } } as unknown as GeolocationPosition);
      };
      w.reply = answer;
      if (w.nextReply !== "wait") setTimeout(() => answer(w.nextReply), 30);
    };
  }, { reply, permission });
}
const asked = (page: Page) => page.evaluate(() => (window as unknown as { asked: number }).asked);
const replyNow = (page: Page, reply: Reply) =>
  page.evaluate((r) => (window as unknown as { reply: (r: unknown) => void }).reply(r), reply);
const nextReply = (page: Page, reply: Reply) =>
  page.evaluate((r) => void ((window as unknown as { nextReply: unknown }).nextReply = r), reply);

test.describe("with the browser's own position", () => {
  test.use({ permissions: ["geolocation"], geolocation: HERE });

  test("AC-CS-007, 008-1, 008-2, 002-4: nearest first, then a district by name without distances", async ({ page }) => {
    await page.goto("/courts?district=" + encodeURIComponent("ลาดพร้าว"));
    await expect(page.locator(".court .km")).toHaveCount(0); // AC-CS-008-3
    await nearMe(page).click();
    await expect(title(page, "พบ 5 สนาม เรียงจากใกล้ไปไกล")).toBeVisible();
    await expect(page.getByText(STRAIGHT)).toBeVisible();
    await expect(names(page)).toHaveText(NAMES);
    await expect(page.locator(".court .km")).toHaveText(KM);
    await expect(page.getByRole("button", { name: "เลือกเขต ทุกเขต" })).toBeVisible();
    await expect(page).toHaveURL("/courts");
    expect(await page.content()).not.toContain("สนามเก่าสมมติ");

    await choose(page, "บางกะปิ");
    await expect(names(page)).toHaveText(["คอร์ทสมมติ หัวหมาก", "บ้านแบดริมคลอง", "สนามแบดลูกขนไก่ทอง"]);
    await expect(page.locator(".court .km")).toHaveCount(0);
    await choose(page, "ห้วยขวาง"); // its court has no position
    await expect(names(page)).toHaveText(["แบดฮอลล์สมมติ"]);
    await choose(page, "ทุกเขต");
    await expect(title(page, "พบ 7 สนามในกรุงเทพฯ")).toBeVisible();
    await expect(page.locator(".court .km")).toHaveCount(0);
  });

  test("AC-CS-009-4 and 019-3: the home page shows the five nearest courts at once", async ({ page }) => {
    await page.goto("/");
    await expect(title(page, "สนามใกล้คุณ")).toBeVisible();
    await expect(panels(page)).toHaveText(NAMES);
    await expect(page.locator(".panel .km")).toHaveText(KM);
    await expect(page.locator(".recommended").getByText(STRAIGHT)).toBeVisible();
    await expect(page.getByRole("button", { name: "ใช้ตำแหน่ง" })).toHaveCount(0);
  });

  test("AC-CS-009-3: the position never leaves the browser and is not saved", async ({ page, context }) => {
    const sent: string[] = [];
    page.on("request", (r) => sent.push(r.url() + JSON.stringify(r.headers()) + (r.postData() ?? "")));
    await page.goto("/");
    await expect(title(page, "สนามใกล้คุณ")).toBeVisible();
    await page.getByRole("link", { name: "ดูสนามทั้งหมด" }).click();
    await nearMe(page).click();
    await expect(names(page)).toHaveText(NAMES);
    expect(sent.length).toBeGreaterThan(3);
    const saved = await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }, location.href, history.state]));
    for (const text of [...sent, saved, JSON.stringify(await context.cookies())]) expect(text).not.toContain("13.757");
  });
});

test("AC-CS-009-2: asks only when pressed, and says it is looking", async ({ page }) => {
  await browserSays(page, "wait");
  await page.goto("/courts");
  await choose(page, "บางนา");
  expect(await asked(page)).toBe(0); // AC-CS-009-1
  await nearMe(page).click();
  await expect(finding(page)).toHaveAttribute("aria-disabled", "true");
  await finding(page).click({ force: true });
  expect(await asked(page)).toBe(1);
  await replyNow(page, HERE);
  await expect(names(page)).toHaveText(NAMES);
  await expect(nearMe(page)).toBeVisible();
});

for (const [ac, code, text] of [["010-1 and 4", 1, NOT_ALLOWED], ["010-2 and 4", 2, NOT_FOUND], ["010-2", 3, NOT_FOUND]] as const) {
  test(`AC-CS-${ac}, 010-3: error ${code} is explained, the list stays, and both ways on work`, async ({ page }) => {
    await browserSays(page, { code });
    await page.goto("/courts?district=" + encodeURIComponent("บางนา"));
    await nearMe(page).click();
    await expect(page.getByRole("status").getByText(text)).toBeVisible();
    await expect(names(page)).toHaveText(["คอร์ทตัวอย่างบางนา"]);
    await expect(page.getByRole("button", { name: "เลือกเขต เขตบางนา" })).toBeVisible();
    await choose(page, "ลาดพร้าว");
    await expect(names(page)).toHaveText(["สนามตัวอย่างลาดพร้าว"]);
    await expect(page.getByText(text)).toHaveCount(0);
    await nextReply(page, HERE);
    await nearMe(page).click();
    await expect(names(page)).toHaveText(NAMES);
  });
}

test("AC-CS-010-2: a browser that never answers is given up after 10 seconds", async ({ page }) => {
  await page.clock.install();
  await browserSays(page, "wait", "granted");
  await page.goto("/courts");
  await nearMe(page).click();
  await expect(finding(page)).toBeVisible();
  await page.clock.runFor(10_500);
  await expect(page.getByText(NOT_FOUND)).toBeVisible();
  await expect(nearMe(page)).toBeVisible();
});

test("AC-CS-008-5: a rough position still sorts, with a warning that leaves with a district", async ({ page }) => {
  await browserSays(page, { ...HERE, accuracy: 1500 });
  await page.goto("/courts");
  await nearMe(page).click();
  await expect(page.getByText(ROUGH)).toBeVisible();
  await expect(names(page)).toHaveText(NAMES);
  await choose(page, "บางนา");
  await expect(page.getByText(ROUGH)).toHaveCount(0);
});

test("a late position changes nothing after a district is chosen or the page is left", async ({ page }) => {
  await browserSays(page, "wait");
  await page.goto("/courts");
  await nearMe(page).click();
  await choose(page, "บางนา");
  await replyNow(page, HERE);
  await expect(nearMe(page)).toBeVisible();
  await expect(names(page)).toHaveText(["คอร์ทตัวอย่างบางนา"]);
  await expect(page).toHaveURL(/district=/);
});

test("AC-CS-008-3 and 009-1: after a court's page the list is by name again, and near me works again", async ({ page }) => {
  await browserSays(page, HERE);
  await page.goto("/courts");
  const ways = [
    () => page.getByRole("link", { name: "กลับ", exact: true }).click(),
    () => page.goBack(),
  ];
  for (const [index, goBack] of ways.entries()) {
    await nearMe(page).click();
    await expect(names(page)).toHaveText(NAMES);
    await page.getByRole("link", { name: NAMES[1] }).click();
    await expect(page.getByRole("heading", { level: 1, name: NAMES[1] })).toBeVisible();
    await goBack();
    await expect(page).toHaveURL("/courts");
    await expect(title(page, "พบ 7 สนามในกรุงเทพฯ")).toBeVisible();
    await expect(page.locator(".court .km")).toHaveCount(0);
    expect(await asked(page), "only a press asks for the position").toBe(index + 1);
  }
  await nearMe(page).click();
  await expect(page.locator(".court .km")).toHaveText(KM);
});

test("AC-CS-009-4: the home page shows the nearest courts again after a court's page", async ({ page }) => {
  await browserSays(page, HERE, "granted");
  await page.goto("/");
  await expect(panels(page)).toHaveText(NAMES);
  await page.getByRole("link", { name: `ดูสนาม ${NAMES[0]}` }).click();
  await expect(page.getByRole("heading", { level: 1, name: NAMES[0] })).toBeVisible();
  await page.getByRole("link", { name: "กลับ", exact: true }).click();
  await expect(title(page, "สนามใกล้คุณ")).toBeVisible();
  await expect(page.locator(".panel .km")).toHaveText(KM);
});

test("Back from the nearest courts returns to the district, without distances", async ({ page }) => {
  await browserSays(page, HERE);
  await page.goto("/courts");
  await choose(page, "บางนา");
  await nearMe(page).click();
  await expect(names(page)).toHaveText(NAMES);
  await page.goBack();
  await expect(names(page)).toHaveText(["คอร์ทตัวอย่างบางนา"]);
  await expect(page.locator(".court .km")).toHaveCount(0);
});

for (const name of ["สนามใกล้ฉัน", "ใช้ตำแหน่ง"]) {
  test(`AC-CS-019-3: "${name}" on the home page shows the nearest courts`, async ({ page }) => {
    await browserSays(page, "wait");
    await page.goto("/");
    await expect(title(page, "สนามแนะนำในกรุงเทพฯ")).toBeVisible();
    expect(await asked(page)).toBe(0);
    await page.getByRole("button", { name }).click();
    await expect(finding(page)).toHaveCount(2);
    await expect(title(page, "สนามแนะนำในกรุงเทพฯ")).toBeInViewport();
    await replyNow(page, HERE);
    await expect(title(page, "สนามใกล้คุณ")).toBeFocused();
    await expect(title(page, "สนามใกล้คุณ")).toBeInViewport();
    await expect(panels(page)).toHaveText(NAMES);
  });
}

test("AC-CS-019-2: the home page explains a failure and keeps the recommended courts", async ({ page }) => {
  await browserSays(page, { code: 1 });
  await page.goto("/");
  await page.getByRole("button", { name: "ใช้ตำแหน่ง" }).click();
  await expect(page.locator(".recommended").getByText(NOT_ALLOWED)).toBeVisible();
  await expect(title(page, "สนามแนะนำในกรุงเทพฯ")).toBeVisible();
  await expect(panels(page)).toHaveCount(5);
  await expect(page.locator(".recommended .km")).toHaveCount(0);
  await nextReply(page, { ...HERE, accuracy: 5000 });
  await page.getByRole("button", { name: "ใช้ตำแหน่ง" }).click();
  await expect(title(page, "สนามใกล้คุณ")).toBeVisible();
  await expect(page.locator(".recommended").getByText(ROUGH)).toBeVisible();
});

test("AC-CS-018: every state fits every size, and the buttons work with a keyboard", async ({ page }) => {
  await browserSays(page, "wait");
  for (const path of ["/courts?district=" + encodeURIComponent("ป้อมปราบศัตรูพ่าย"), "/"]) {
    await page.goto(path);
    const button = path === "/" ? page.getByRole("button", { name: "ใช้ตำแหน่ง" }) : nearMe(page);
    const fits = async (state: string) => {
      for (const width of [360, 768, 1023, 1024, 1280]) {
        await page.setViewportSize({ width, height: 800 });
        expect(await pageWidth(page), `${path} ${state} ${width}`).toBeLessThanOrEqual(width);
        expect(await tooSmall(page), `${path} ${state} ${width}`).toEqual([]);
      }
    };
    await expect(button).toBeVisible();
    await fits("start");
    await button.focus();
    await page.keyboard.press("Enter");
    await expect(finding(page).first()).toBeVisible();
    await fits("looking");
    await replyNow(page, { code: 1 });
    await expect(page.getByText(NOT_ALLOWED)).toBeVisible();
    await fits("failed");
    await button.focus();
    await page.keyboard.press("Space");
    await replyNow(page, { ...HERE, accuracy: 3000 });
    await expect(page.locator(".km").first()).toBeAttached();
    await fits("found");
    expect(await controls(page).count()).toBeGreaterThan(3);
  }
});

faultyTest.describe("with a pretend database", () => {
  faultyTest("AC-CS-008-4: no court has a position", async ({ page }) => {
    await browserSays(page, HERE);
    await page.goto("/courts");
    await nearMe(page).click();
    await expect(page.getByText(NO_DISTANCES)).toBeVisible();
    await expect(names(page)).toHaveCount(2);
    await choose(page, "สาทร");
    await expect(names(page)).toHaveText(["สนามทดสอบ 2"]);
    await expect(page.getByText(NO_DISTANCES)).toHaveCount(0);

    await page.goto("/");
    await page.getByRole("button", { name: "ใช้ตำแหน่ง" }).click();
    await expect(page.getByText(NO_DISTANCES)).toBeVisible();
    await expect(title(page, "สนามแนะนำในกรุงเทพฯ")).toBeVisible();
  });

  faultyTest("AC-CS-019-3: only the five nearest of many", async ({ page, app }) => {
    app.database.rows = Array.from({ length: 9 }, (_, i) => row(i + 1, { latitude: 14 - i / 100, longitude: 100.64 }));
    await browserSays(page, HERE, "granted");
    await page.goto("/");
    await expect(panels(page)).toHaveText([9, 8, 7, 6, 5].map((n) => `สนามทดสอบ ${n}`));
  });

  faultyTest("no courts at all: no question about the position", async ({ page, app }) => {
    app.database.rows = [];
    await browserSays(page, HERE, "granted");
    await page.goto("/");
    await expect(page.getByTestId("skeleton")).toHaveCount(0);
    await page.getByRole("button", { name: "สนามใกล้ฉัน" }).click();
    await expect(title(page, "ยังไม่มีสนาม")).toBeVisible();
    await expect(nearMe(page)).toHaveCount(0);
    expect(await asked(page)).toBe(0);
  });
});
