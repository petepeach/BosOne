import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.PORT ?? 3177);
const phone = { viewport: { width: 360, height: 740 } };
const computer = { viewport: { width: 1280, height: 800 } };

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  workers: 4,
  use: { baseURL: `http://localhost:${PORT}` },
  // Safari is tested with its engine, WebKit. Edge uses the same engine as Chrome.
  projects: [
    { name: "chrome-phone", use: { ...devices["Desktop Chrome"], ...phone, hasTouch: true } },
    { name: "chrome-computer", use: { ...devices["Desktop Chrome"], ...computer } },
    { name: "safari-phone", use: { ...devices["iPhone 13"], ...phone } },
    { name: "safari-computer", use: { ...devices["Desktop Safari"], ...computer } },
    { name: "firefox-phone", use: { ...devices["Desktop Firefox"], ...phone } },
    { name: "firefox-computer", use: { ...devices["Desktop Firefox"], ...computer } },
  ],
  webServer: {
    command: `npm run build && npm run start -- -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    timeout: 120_000,
  },
});
