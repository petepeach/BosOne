import { existsSync } from "node:fs";
import { defineConfig, devices } from "@playwright/test";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const PORT = Number(process.env.PORT ?? 3177);
const FACEBOOK_GRAPH_URL = `http://127.0.0.1:${PORT + 3}`;
const phone = { viewport: { width: 360, height: 740 } };
const computer = { viewport: { width: 1280, height: 800 } };

export default defineConfig({
  testDir: "e2e",
  testIgnore: "admin.spec.ts", // has its own settings, see playwright.admin.config.ts
  fullyParallel: true,
  workers: 4,
  use: { baseURL: `http://localhost:${PORT}`, ignoreHTTPSErrors: true },
  // Safari is tested with its engine, WebKit. Edge uses the same engine as Chrome.
  projects: [
    { name: "chrome-phone", use: { ...devices["Desktop Chrome"], ...phone, hasTouch: true } },
    { name: "chrome-computer", use: { ...devices["Desktop Chrome"], ...computer } },
    { name: "safari-phone", use: { ...devices["iPhone 13"], ...phone } },
    { name: "safari-computer", use: { ...devices["Desktop Safari"], ...computer } },
    { name: "firefox-phone", use: { ...devices["Desktop Firefox"], ...phone } },
    { name: "firefox-computer", use: { ...devices["Desktop Firefox"], ...computer } },
  ],
  webServer: [
    {
      // Plays LINE, Google and Facebook. Port + 2, and + 3 for what our server asks Facebook.
      command: "npm run db:login",
      url: `https://localhost:${PORT + 2}`,
      ignoreHTTPSErrors: true,
      env: { PORT: String(PORT), SITE_URL: `http://localhost:${PORT}`, FACEBOOK_GRAPH_URL },
    },
    {
      command: `npm run build && npm run start -- -p ${PORT}`,
      url: `http://localhost:${PORT}`,
      timeout: 120_000,
      // A made-up key. The tests answer for Google themselves.
      env: { SITE_URL: `http://localhost:${PORT}`, GOOGLE_MAPS_EMBED_KEY: "test-key", FACEBOOK_GRAPH_URL },
    },
    {
      // The same build with sign up closed, no working email and no key for the map. Started after the first one is ready.
      command: `npm run start -- -p ${PORT + 1}`,
      url: `http://localhost:${PORT + 1}`,
      env: { SITE_URL: `http://localhost:${PORT}`, SIGNUP_WITH_DRAFT_POLICY: "", TEST_PAGES: "", GOOGLE_MAPS_EMBED_KEY: "", SMTP_URL: "smtp://127.0.0.1:9" },
    },
  ],
});
