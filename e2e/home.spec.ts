import { expect, test, type Page } from "@playwright/test";
import { DISTRICTS } from "../lib/districts";
import { HOME_TITLE, heading, holdScripts } from "./helpers";

const running = (page: Page) =>
  page.evaluate(() =>
    document.getAnimations().filter((a) => {
      const target = (a.effect as KeyframeEffect).target as Element;
      return a.playState === "running" && target.closest(".hero, .belt");
    }).length,
  );

/** A press before the script of the page is ready does nothing. The script sets data-moved when it starts. */
const scriptReady = (page: Page) => expect(page.locator(".stage")).toHaveAttribute("data-moved", "false");

test("AC-CS-019-1: a guest sees the districts, the four services and at most five courts", async ({ page }) => {
  await page.goto("/");
  await expect(heading(page, HOME_TITLE)).toBeVisible();
  await expect(page.locator(".belt a:not([aria-hidden])")).toHaveText([...DISTRICTS]);
  await expect(page.locator(".service h3")).toHaveText(["หาสนาม", "เข้าก๊วน", "จัดก๊วน", "ก๊วนของฉัน"]);
  await expect(page.locator("a.service")).toHaveCount(4);
  await expect(page.locator(".panel")).toHaveCount(5);
  await expect(page.getByText("สนามเก่าสมมติ")).toHaveCount(0);
});

test("AC-CS-019-2: recommended courts follow the rule and show no distance", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "สนามแนะนำในกรุงเทพฯ" })).toBeVisible();
  await expect(page.locator(".panel-info h3")).toHaveText([
    "สนามแบดลูกขนไก่ทอง",
    "สนามตัวอย่างลาดพร้าว",
    "คอร์ทตัวอย่างบางนา",
    /^ศูนย์ฝึกแบดมินตัน/,
    "บ้านแบดริมคลอง", // fills the fifth place: no price, but checked last of the rest
  ]);
  await expect(page.locator(".recommended")).not.toContainText("กม.");
});

test("a district name opens its courts", async ({ page }) => {
  await page.goto("/");
  const link = page.locator(".belt").getByRole("link", { name: "บางกะปิ", exact: true });
  await link.focus(); // stops the row, like a keyboard would
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "พบ 3 สนามในเขตบางกะปิ" })).toBeVisible();
});

test("the service box and the button open the court list", async ({ page }) => {
  for (const name of [/^หาสนาม/, /ดูสนามทั้งหมด/]) {
    await page.goto("/");
    await page.getByRole("main").getByRole("link", { name }).click();
    await expect(heading(page, /^ค้นหาสนาม$/)).toBeVisible();
    await expect(page).toHaveURL("/courts");
  }
});

test("the opening and the end of the page lead to the groups, the courts and the privacy page", async ({ page }) => {
  const places = [
    [".stage-buttons", "ดูก๊วน", "/groups", /^ก๊วนที่เปิดรับ$/],
    [".organize nav", "ค้นหาสนาม", "/courts", /^ค้นหาสนาม$/],
    [".organize nav", "ดูก๊วน", "/groups", /^ก๊วนที่เปิดรับ$/],
    [".organize nav", "นโยบายความเป็นส่วนตัว", "/privacy", /^นโยบายความเป็นส่วนตัว$/],
  ] as const;
  for (const [part, name, url, title] of places) {
    await page.goto("/");
    await page.locator(part).getByRole("link", { name, exact: true }).click();
    await expect(heading(page, title)).toBeVisible();
    await expect(page).toHaveURL(url);
  }
});

test("the last part of the page asks a guest to log in before creating a group, and fits the screen", async ({ page }) => {
  await page.goto("/");
  const end = page.locator(".organize");
  await expect(page.locator("main > :last-child")).toHaveClass("organize");
  await expect(end.getByRole("heading", { name: "จัดก๊วนของคุณกับ BOS" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  for (const link of await end.getByRole("link").all()) expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await end.getByRole("link", { name: "สร้างก๊วน" }).click();
  await expect(page.getByText("เข้าสู่ระบบเพื่อสร้างก๊วน")).toBeVisible();
  await expect(page).toHaveURL("/login?for=create&next=%2Fgroups%2Fnew");
});

test("pressing a court opens it and closes the others", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "คอร์ทตัวอย่างบางนา เขตบางนา" }).click();
  await expect(page.getByRole("heading", { name: "คอร์ทตัวอย่างบางนา" })).toBeVisible();
  await expect(page.locator('.panel [aria-expanded="true"]')).toHaveCount(1);
  await expect(page.getByRole("heading", { name: "สนามแบดลูกขนไก่ทอง" })).toBeHidden();
});

test("AC-CS-019-5: the pause button stops every moving picture, and starts it again", async ({ page }) => {
  await page.goto("/");
  await scriptReady(page);
  await expect.poll(() => running(page)).toBeGreaterThan(5);
  await page.getByRole("button", { name: "หยุดภาพเคลื่อนไหว" }).first().click();
  await expect.poll(() => running(page)).toBe(0);
  const place = () => page.locator(".belt > div").evaluate((e) => e.getBoundingClientRect().x);
  // Safari says "paused" before the pause takes effect, and the row takes its last step in between. `ready` is when it has taken effect.
  await page.locator(".belt > div").evaluate((e) => Promise.all(e.getAnimations().map((a) => a.ready)));
  const before = await place();
  await page.waitForTimeout(500);
  expect(await place()).toBe(before);
  await expect(page.getByRole("button", { name: "เล่นภาพเคลื่อนไหว" })).toHaveCount(2);
  await page.getByRole("button", { name: "เล่นภาพเคลื่อนไหว" }).first().click();
  await expect.poll(() => running(page)).toBeGreaterThan(5);
});

test("AC-CS-019-5: nothing moves when the device asks for less motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(heading(page, HOME_TITLE)).toBeVisible();
  await expect.poll(() => running(page)).toBe(0);
  await expect(page.locator(".stage")).toHaveAttribute("data-moved", "false"); // the script has run
  await expect(page.locator(".layer.colour")).toHaveCSS("clip-path", "none"); // the whole drawing has colour
  await expect(page.getByRole("button", { name: "หยุดภาพเคลื่อนไหว" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "บริการของ BOS" })).toBeVisible();
});

test("the drawing gets its colour while scrolling, and starts in the right place without the script", async ({ page, browser }) => {
  await page.goto("/");
  const circle = (p: Page) => p.locator(".ring").evaluate((e) => {
    const { x, y, width } = e.getBoundingClientRect();
    return { x, y, width };
  });
  await expect(page.locator(".stage")).toHaveAttribute("data-moved", "false");
  const first = await circle(page);

  const plain = await browser.newContext({ javaScriptEnabled: false, viewport: page.viewportSize()! });
  const other = await plain.newPage();
  await other.goto(page.url());
  const unscripted = await circle(other);
  expect(Math.abs(unscripted.x - first.x)).toBeLessThan(12);
  expect(Math.abs(unscripted.width - first.width)).toBeLessThan(12);
  await plain.close();

  await page.evaluate(() => window.scrollTo(0, window.innerHeight * 1.5));
  await expect.poll(async () => (await circle(page)).width).toBeGreaterThan(first.width * 2);
  await expect(page.getByRole("button", { name: "เลื่อนลง" })).toBeHidden();
});

test("nothing in the opening moves when the bars of a phone's browser come and go, and the drawing fills the screen", async ({ page }) => {
  await page.setViewportSize({ width: 440, height: 760 });
  await page.goto("/");
  await scriptReady(page);
  const look = () =>
    page.evaluate(() => {
      const box = (selector: string) => {
        const { x, y, width, height } = document.querySelector(selector)!.getBoundingClientRect();
        return [x, y, width, height].map(Math.round);
      };
      const circle = getComputedStyle(document.querySelector(".layer.colour")!).clipPath;
      return { circle, ring: box(".ring"), panda: box(".colour .panda-pal"), title: box("h1"), buttons: box(".stage-buttons"), scroll: Math.round(scrollY) };
    });
  // How far the stage and the floor of both drawings are short of the bottom of the screen.
  const short = () =>
    page.evaluate(() =>
      [".stage", ".lines", ".colour .scene-box.tall"].map((selector) =>
        Math.max(0, Math.round(innerHeight - document.querySelector(selector)!.getBoundingClientRect().bottom)),
      ),
    );
  const resized = (height: number) =>
    page.evaluate((h) => new Promise<void>((done) => {
      const wait = () => (innerHeight === h ? requestAnimationFrame(() => requestAnimationFrame(() => done())) : requestAnimationFrame(wait));
      wait();
    }), height);
  await page.getByRole("button", { name: "หยุดภาพเคลื่อนไหว" }).first().click(); // the panda moves a little by itself
  for (const scroll of [0, 300, 500, 900]) {
    await page.evaluate((y) => new Promise<void>((done) => {
      scrollTo(0, y);
      requestAnimationFrame(() => requestAnimationFrame(() => done()));
    }), scroll);
    const before = await look();
    for (const height of [850, 760]) {
      await page.setViewportSize({ width: 440, height });
      await resized(height);
      expect(await look(), `${height} px high, scrolled ${scroll}`).toEqual(before);
      expect(await short(), `${height} px high, scrolled ${scroll}`).toEqual([0, 0, 0]);
    }
  }
  // Another width is another screen, such as a phone that was turned.
  await page.evaluate(() => scrollTo(0, 0));
  const upright = await look();
  await page.setViewportSize({ width: 850, height: 440 });
  await expect.poll(async () => (await look()).circle).not.toBe(upright.circle);
  expect(await page.locator(".stage").evaluate((e) => e.clientHeight)).toBe(440);
});

test("the drawing is not made again when the bars of a phone's browser come and go", async ({ page }) => {
  await page.setViewportSize({ width: 440, height: 775 });
  await page.goto("/");
  await scriptReady(page);
  await page.evaluate(() => scrollTo(0, 400));
  await expect(page.locator(".stage")).toHaveAttribute("data-moved", "true");
  // Every size in the opening but that of the stage, which is the window over the drawing. In Safari a new size means drawing the whole layer again.
  await page.evaluate(() => {
    const seen: string[] = [];
    const sizes = new Map<Element, string>();
    const watch = new ResizeObserver((all) => {
      for (const { target, contentRect: { width, height } } of all) {
        const size = `${Math.round(width)}x${Math.round(height)}`;
        if (sizes.has(target) && sizes.get(target) !== size) seen.push(`${target.className} ${sizes.get(target)} to ${size}`);
        sizes.set(target, size);
      }
    });
    for (const part of document.querySelectorAll(".layer, .layer .scene-box, .lines, .lines img, .ring")) watch.observe(part);
    Object.assign(window, { seen });
  });
  for (const height of [870, 775]) {
    await page.setViewportSize({ width: 440, height });
    await expect.poll(() => page.locator(".stage").evaluate((e) => e.clientHeight)).toBe(height);
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  }
  expect(await page.evaluate(() => (window as unknown as { seen: string[] }).seen)).toEqual([]);
  // A filter on the drawing is worked out again for every new size of the page. The wobble is in the pictures instead.
  const filters = await page.locator(".stage .layer, .stage .layer *").evaluateAll((all) => all.filter((e) => getComputedStyle(e).filter !== "none").length);
  expect(filters).toBe(0);
});

test("each screen shape gets its own pencil picture", async ({ page }) => {
  for (const [width, height, name] of [[390, 664, "tall-phone"], [820, 1180, "tall-tablet"], [844, 340, "wide-low"], [1440, 900, "wide"]] as const) {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    const picture = page.locator(".lines img");
    await expect.poll(() => picture.evaluate((e: HTMLImageElement) => e.complete && e.naturalWidth > 0 && e.currentSrc)).toContain(`/${name}.`);
  }
});

test("the bars of a phone's browser cover no button, only the spare floor of the drawing", async ({ page, browser }) => {
  // A test browser has no such bars. So say in the style sheet that they cover 100 px.
  await page.route(/\.css/, async (route) => {
    const answer = await route.fetch();
    await route.fulfill({ response: answer, body: (await answer.text()).replaceAll("100svh", "calc(100lvh - 100px)") });
  });
  await page.goto("/");
  const screen = page.viewportSize()!.height;
  for (const button of [page.getByRole("button", { name: "เลื่อนลง" }), page.locator(".stage .pause")]) {
    const { y, height } = (await button.boundingBox())!;
    expect(Math.abs(screen - 100 - 20 - (y + height))).toBeLessThan(2);
  }
  expect(await page.locator(".stage").evaluate((e) => e.clientHeight)).toBe(screen);
  // The picture is the same as on a screen that is 100 px lower.
  const ring = async (p: Page) => {
    await scriptReady(p);
    return p.locator(".ring").evaluate((e) => {
      const { x, y, width } = e.getBoundingClientRect();
      return [x, y, width].map(Math.round);
    });
  };
  const lower = await browser.newContext({ viewport: { width: page.viewportSize()!.width, height: screen - 100 } });
  const other = await lower.newPage();
  await other.goto(page.url());
  expect(await ring(page)).toEqual(await ring(other));
  await lower.close();
});

// Safari once left the pencil lines out on sharp screens: iPads, MacBooks and bigger.
for (const [width, height] of [[390, 664], [820, 1180], [1024, 1366], [1090, 1366], [1100, 1400], [1023, 1080], [1194, 834], [1366, 1024], [1440, 900], [1728, 1000], [1920, 1080], [1920, 1200], [1080, 1920], [2560, 1440]]) {
  test(`the pencil lines are there on a sharp screen of ${width}x${height}`, async ({ browser, baseURL }, info) => {
    test.skip(info.project.name.endsWith("phone"), "the same as at computer size: this test sets its own screen");
    const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2 });
    const page = await context.newPage();
    await page.goto(baseURL!);
    await scriptReady(page);
    // The buildings on the left, away from the circle of colour.
    const clip = { x: 0, y: height * 0.45, width: width * 0.2, height: height * 0.2 };
    const reader = await context.newPage();
    const inked = async () => {
      const picture = (await page.screenshot({ clip })).toString("base64");
      return reader.evaluate(async (data) => {
        const image = new Image();
        image.src = `data:image/png;base64,${data}`;
        await image.decode();
        const canvas = document.createElement("canvas");
        canvas.width = image.width;
        canvas.height = image.height;
        const draw = canvas.getContext("2d")!;
        draw.drawImage(image, 0, 0);
        const { data: dots } = draw.getImageData(0, 0, image.width, image.height);
        let dark = 0;
        for (let i = 0; i < dots.length; i += 4) if (dots[i] < 215) dark++;
        return (400 * dark) / dots.length; // percent
      }, picture);
    };
    await expect.poll(inked, { timeout: 15_000 }).toBeGreaterThan(2);
    // They stay there after a scroll.
    await page.evaluate(() => scrollTo(0, 300));
    await expect(page.locator(".stage")).toHaveAttribute("data-moved", "true");
    await page.evaluate(() => scrollTo(0, 0));
    await scriptReady(page);
    await expect.poll(inked).toBeGreaterThan(2);
    await context.close();
  });
}

test("when the page opens with the bars of a phone's browser hidden and they come, the button down is not on the panda", async ({ page }) => {
  const resize = async (height: number) => {
    await page.setViewportSize({ width: 440, height });
    await page.waitForFunction((h) => innerHeight === h, height);
    await page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
  };
  const free = () =>
    page.evaluate(() => {
      const button = document.querySelector(".more")!.getBoundingClientRect();
      return [...document.querySelectorAll(".colour .tall .panda-pal :is(path, ellipse, circle, rect)")]
        .map((e) => e.getBoundingClientRect())
        .every((r) => button.right <= r.left || button.left >= r.right || button.bottom <= r.top || button.top >= r.bottom);
    });
  const circle = () => page.locator(".layer.colour").evaluate((e) => getComputedStyle(e).clipPath);
  await page.setViewportSize({ width: 440, height: 850 });
  await page.goto("/");
  await scriptReady(page);
  await resize(760);
  await expect.poll(free).toBe(true);
  // From now on nothing moves.
  const first = await circle();
  for (const height of [850, 760]) {
    await resize(height);
    expect(await circle()).toBe(first);
  }
  // Further down the button is not there, so the picture waits until the page is back at the top.
  await resize(850);
  await page.reload();
  await scriptReady(page);
  await page.evaluate(() => scrollTo(0, 400));
  await expect(page.locator(".stage")).toHaveAttribute("data-moved", "true");
  const down = await circle();
  await resize(760);
  expect(await circle()).toBe(down);
  await page.evaluate(() => scrollTo(0, 0));
  await scriptReady(page);
  await expect.poll(free).toBe(true);
});

test("the scroll changes only the circle, so that Safari keeps up", async ({ page }) => {
  await page.goto("/");
  await scriptReady(page);
  // Each on its own layer: otherwise Safari draws the pencil lines again for every frame.
  for (const part of [".layer.pencil", ".layer.colour", ".ring"]) await expect(page.locator(part)).toHaveCSS("will-change", "transform");
  const styles = () => page.locator(".hero, .stage, .layer.pencil").evaluateAll((all) => all.map((e) => e.getAttribute("style")));
  const before = await styles();
  const circle = () => page.locator(".layer.colour").evaluate((e) => getComputedStyle(e).clipPath);
  const first = await circle();
  await page.evaluate(() => scrollTo(0, innerHeight));
  await expect.poll(circle).not.toBe(first);
  expect(await styles()).toEqual(before);
});

test("the button in the opening goes to the districts", async ({ page }) => {
  await page.goto("/");
  await scriptReady(page);
  await page.getByRole("button", { name: "เลื่อนลง" }).click();
  await expect(page.getByRole("heading", { name: /ค้นหาได้ครบ/ })).toBeInViewport();
  // A longer scroll passes the title too, so check that the page comes to rest at this section.
  await expect.poll(() => page.locator("#districts").evaluate((e) => Math.abs(Math.round(e.getBoundingClientRect().top)))).toBeLessThan(2);
});

test("before the page is ready, the pause button and the button down show that they are off", async ({ page }) => {
  const open = await holdScripts(page);
  await page.goto("/", { waitUntil: "commit" });
  const pauses = page.getByRole("button", { name: "หยุดภาพเคลื่อนไหว" });
  const down = page.getByRole("button", { name: "เลื่อนลง" });
  for (const button of [pauses.first(), pauses.last(), down]) {
    await expect(button).toBeDisabled();
    await expect(button).toHaveCSS("opacity", "0.5");
  }
  open();
  for (const button of [pauses.first(), pauses.last(), down]) {
    await expect(button).toBeEnabled();
    await expect(button).toHaveCSS("opacity", "1");
  }
  // The first press works.
  await pauses.first().click();
  await expect(page.getByRole("button", { name: "เล่นภาพเคลื่อนไหว" })).toHaveCount(2);
  await down.click();
  await expect(page.locator("#districts")).toBeInViewport();
});

test("AC-CS-018-3: tablets get the phone layout, and computers start at 1024 px", async ({ page }) => {
  for (const [width, height] of [[768, 1024], [821, 740], [1023, 740], [1024, 740]]) {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await expect(page.locator(".panel").nth(1)).toBeVisible();
    const computer = width >= 1024;
    const at = `${width} px`;
    await expect(page.getByRole("button", { name: "เปิดเมนู" }), at).toBeVisible({ visible: !computer });
    await expect(page.getByRole("navigation", { name: "เมนูหลัก" }), at).toBeVisible({ visible: computer });
    // Side by side means the same top edge.
    const sideBySide = (selector: string) =>
      page.locator(selector).evaluateAll(([a, b]) => Math.abs(a.getBoundingClientRect().top - b.getBoundingClientRect().top) < 2);
    expect(await sideBySide(".service"), `services at ${at}`).toBe(computer);
    expect(await sideBySide(".panel"), `courts at ${at}`).toBe(computer);
  }
});

// Upright and sideways phones, tablets, and low or narrow computer windows.
const SHAPES = [
  [320, 568], [360, 520], [412, 560], [414, 600], [480, 610], [360, 640], [390, 664], [360, 480], [568, 320], [640, 360], [667, 375], [800, 360], [844, 340], [932, 430],
  [600, 600], [500, 500], [768, 954], [768, 1024], [820, 800], [1023, 740], [1023, 1366], [1024, 768], [1024, 1366],
  [1024, 635], [1180, 665], [1280, 560], [1280, 621], [1280, 740], [1366, 650], [1440, 785], [1536, 730], [1680, 800], [1920, 950],
];

for (const reducedMotion of ["no-preference", "reduce"] as const) {
  test(`the title and the buttons are clear of the panda and the menu on every screen shape, motion: ${reducedMotion}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion });
    await page.goto("/");
    for (const [width, height] of SHAPES) {
      await page.setViewportSize({ width, height });
      const problems = () =>
        page.evaluate(() => {
          const visible = (selector: string) =>
            [...document.querySelectorAll(selector)].map((e) => e.getBoundingClientRect()).find((r) => r.width > 0)!;
          const panda = visible(".colour .panda-pal");
          // Each drawn part on its own: the box around the whole panda has empty corners.
          const parts = [...document.querySelectorAll(".colour .panda-pal :is(path, ellipse, circle, rect)")]
            .map((e) => e.getBoundingClientRect())
            .filter((r) => r.width > 0);
          const bar = visible(".topbar");
          const stage = visible(".stage");
          const ring = visible(".ring") as DOMRect | undefined; // not there with less motion
          const found: string[] = [];
          if (parts.length < 10) found.push("no panda");
          for (const line of document.querySelectorAll("h1 span")) {
            const range = document.createRange();
            range.selectNodeContents(line);
            const text = range.getBoundingClientRect();
            if (text.left < 0 || text.right > stage.right) found.push("title leaves the screen");
            if (text.top < bar.bottom) found.push("title is under the menu");
            const touches = (r: DOMRect) => text.right > r.left && text.left < r.right && text.bottom > r.top && text.top < r.bottom;
            if (parts.some(touches)) found.push("title is on the panda");
            if (ring) {
              // The other title shows inside the circle, so the circle may not reach the letters.
              const x = ring.left + ring.width / 2, y = ring.top + ring.height / 2;
              const dx = Math.max(text.left - x, 0, x - text.right), dy = Math.max(text.top - y, 0, y - text.bottom);
              if (Math.hypot(dx, dy) < ring.width / 2 - 4) found.push("circle is on the title");
            }
          }
          const buttons = [...document.querySelectorAll(".stage-buttons > *")].map((e) => e.getBoundingClientRect());
          if (buttons.length !== 2 || Math.abs(buttons[0].top - buttons[1].top) > 1) found.push("the two buttons are not side by side");
          for (const button of buttons) {
            const free = (r: DOMRect | undefined) =>
              !r || button.right <= r.left || button.left >= r.right || button.bottom <= r.top || button.top >= r.bottom;
            if (button.left < 0 || button.right > stage.right || button.bottom > stage.bottom) found.push("button leaves the screen");
            if (!parts.every(free)) found.push("button is on the panda");
            if (![visible(".more"), visible(".stage .pause"), ...buttons.filter((b) => b !== button)].every(free)) found.push("button is on another button");
          }
          if (panda.top < bar.bottom || panda.left < -4 || panda.right > stage.right + 4) found.push("panda is cut off");
          return found;
        });
      await expect.poll(problems, { message: `${width}x${height}` }).toEqual([]);
    }
  });
}
