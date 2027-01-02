// Plays a page that stayed open while the site was updated: the server no longer knows the actions this page calls.
import { expect, type Page } from "@playwright/test";
import { LOAD_AGAIN, SITE_UPDATED } from "../lib/messages";
import { pageWidth, tooSmall } from "./helpers";

export const message = (page: Page) => page.getByText(SITE_UPDATED);

/** From now on this page is from before the update. Its calls reach the real server with an action that is not there. */
export async function update(page: Page) {
  const sent: string[] = [];
  await page.route("**/*", async (route) => {
    const headers = route.request().headers();
    if (!headers["next-action"]) return route.fallback();
    sent.push(route.request().url());
    await route.continue({ headers: { ...headers, "next-action": "0".repeat(42) } });
  });
  return sent;
}

/** Reads the message, loads the page again with its button, and is on the new version. Nothing may be sent by itself. */
export async function loadAgain(page: Page, sent: string[], secret?: string) {
  await expect(message(page)).toBeVisible();
  expect(sent).toHaveLength(1);
  expect(await pageWidth(page)).toBeLessThanOrEqual(page.viewportSize()!.width);
  expect(await tooSmall(page)).toEqual([]);
  const calls: string[] = [];
  page.on("request", (request) => void (request.headers()["next-action"] && calls.push(request.url())));
  await page.unroute("**/*");
  await Promise.all([page.waitForEvent("load"), page.getByRole("button", { name: LOAD_AGAIN, exact: true }).click()]);
  await expect(message(page)).toHaveCount(0);
  if (secret) await neverStored(page, secret);
  return calls;
}
export async function neverStored(page: Page, secret: string) {
  const stored = await page.evaluate(() => JSON.stringify([{ ...sessionStorage }, { ...localStorage }, document.cookie, location.href]));
  expect(stored).not.toContain(secret);
}
