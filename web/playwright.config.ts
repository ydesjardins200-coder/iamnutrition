import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests: the real site (next start) against the real API and Postgres.
 * Start both first (CI does it), then: npm run e2e. Base URL: E2E_BASE_URL (default http://localhost:3000).
 * PW_CHROMIUM: path to an existing Chromium (optional; otherwise "npx playwright install chromium").
 */
export default defineConfig({
  testDir: "./e2e",
  testMatch: "**/*.e2e.ts",
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000",
    locale: "fr-CA",
    timezoneId: "America/Toronto",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    launchOptions: process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {},
  },
  projects: [
    { name: "mobile", use: { ...devices["Pixel 7"], browserName: "chromium" }, testIgnore: "**/desktop.e2e.ts" },
    { name: "desktop", use: { ...devices["Desktop Chrome"] }, testMatch: "**/desktop.e2e.ts" },
  ],
});
