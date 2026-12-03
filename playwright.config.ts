import { defineConfig, devices } from "@playwright/test";

/**
 * E2E runs against a production build (`npm run build` first) served on :3100.
 * Set E2E_BASE_URL to target an already-running server instead.
 */
const PORT = Number(process.env.E2E_PORT || 3100);
const baseURL = process.env.E2E_BASE_URL || `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 2,
  retries: 0,
  reporter: [["list"], ["json", { outputFile: "docs/reports/e2e-results.json" }]],
  use: {
    baseURL,
    locale: "he-IL",
    trace: "off",
    screenshot: "only-on-failure",
    launchOptions: { executablePath: process.env.PW_CHROMIUM || undefined },
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
    { name: "mobile", use: { ...devices["Pixel 7"] }, testMatch: /journeys|smoke/ },
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: `npx next start -p ${PORT}`,
        url: baseURL,
        reuseExistingServer: true,
        timeout: 120_000,
        env: { DATA_DIR: ".data-e2e", NODE_ENV: "production", ADMIN_PASSWORD: "e2e-admin-pass", RATE_LIMIT_SCALE: "50" },
      },
});
