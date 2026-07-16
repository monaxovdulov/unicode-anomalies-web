import { defineConfig, devices } from "@playwright/test";

const externalBaseUrl = process.env.PLAYWRIGHT_BASE_URL;

export default defineConfig({
  testDir: ".",
  testMatch: ["tests/**/*.spec.ts"],
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: [["list"]],
  use: {
    baseURL: externalBaseUrl ?? "http://127.0.0.1:4187",
    colorScheme: "dark",
    reducedMotion: "no-preference",
    trace: "retain-on-failure",
    screenshot: "only-on-failure"
  },
  expect: {
    toHaveScreenshot: {
      animations: "disabled",
      maxDiffPixelRatio: 0.015
    }
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    {
      name: "firefox",
      use: {
        ...devices["Desktop Firefox"],
        headless: false,
        launchOptions: {
          firefoxUserPrefs: {
            "webgl.disabled": false,
            "webgl.force-enabled": true
          }
        }
      }
    },
    { name: "webkit", use: { ...devices["Desktop Safari"] } }
  ],
  ...(externalBaseUrl ? {} : {
    webServer: {
      command: "pnpm --filter @ufffd/web dev --host 127.0.0.1 --port 4187",
      url: "http://127.0.0.1:4187/healthz.html",
      reuseExistingServer: !process.env.CI,
      timeout: 120000
    }
  })
});
