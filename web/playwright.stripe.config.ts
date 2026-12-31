import { defineConfig, devices } from "@playwright/test";
import base from "./playwright.config";

/** The checkout against the real Stripe sandbox (.github/workflows/caisse.yml): never part of "npm run e2e", which has no Stripe. */
export default defineConfig({
  ...base,
  testDir: "./e2e-stripe",
  testMatch: "**/*.stripe.ts",
  // A second try would pay again.
  retries: 0,
  timeout: 180_000,
  expect: { timeout: 30_000 },
  reporter: "list",
  use: { ...base.use, screenshot: "on", trace: "retain-on-failure" },
  projects: [
    { name: "mobile", use: { ...devices["Pixel 7"], browserName: "chromium" }, testIgnore: "**/ordinateur.stripe.ts" },
    { name: "desktop", use: { ...devices["Desktop Chrome"] }, testMatch: "**/ordinateur.stripe.ts" },
  ],
});
