import { existsSync } from "node:fs";
import { defineConfig, devices } from "@playwright/test";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const PORT = Number(process.env.PORT ?? 3177);
const phone = { viewport: { width: 360, height: 740 } };
const computer = { viewport: { width: 1280, height: 800 } };

export default defineConfig({
  testDir: "e2e",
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
      // Plays LINE and Google. Port + 2.
      command: "npm run db:login",
      url: `https://localhost:${PORT + 2}`,
      ignoreHTTPSErrors: true,
      env: { PORT: String(PORT) },
    },
    {
      command: `npm run build && npm run start -- -p ${PORT}`,
      url: `http://localhost:${PORT}`,
      timeout: 120_000,
      env: { SITE_URL: `http://localhost:${PORT}` },
    },
    {
      // The same build with sign up closed and no working email. Started after the first one is ready.
      command: `npm run start -- -p ${PORT + 1}`,
      url: `http://localhost:${PORT + 1}`,
      env: { SITE_URL: `http://localhost:${PORT}`, SIGNUP_WITH_DRAFT_POLICY: "", TEST_PAGES: "", SMTP_URL: "smtp://127.0.0.1:9" },
    },
  ],
});
