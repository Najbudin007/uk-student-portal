import { defineConfig, devices } from "@playwright/test";

/**
 * E2E suite for the apps/web prototype. Runs against BASE_URL (default: a production build started here).
 * Set CHROME_PATH to use an installed Chrome instead of `npx playwright install chromium`.
 */
const chrome = process.env.CHROME_PATH;
const launchOptions = chrome ? { executablePath: chrome, args: ["--no-sandbox", "--disable-dev-shm-usage"] } : {};

export default defineConfig({
  testDir: "./specs",
  timeout: 60_000,
  fullyParallel: false,
  workers: 2,
  reporter: [["list"]],
  use: { baseURL: process.env.BASE_URL ?? "http://localhost:3000", trace: "retain-on-failure" },
  projects: [
    { name: "mobile", use: { ...devices["Desktop Chrome"], viewport: { width: 360, height: 780 }, launchOptions } },
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1366, height: 900 }, launchOptions } },
  ],
  webServer: process.env.BASE_URL ? undefined : {
    command: "pnpm --filter @repo/web build && pnpm --filter @repo/web start",
    url: "http://localhost:3000",
    reuseExistingServer: true,
    timeout: 300_000,
    cwd: "../..",
  },
});
