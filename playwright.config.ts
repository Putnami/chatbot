import { defineConfig, devices } from "@playwright/test";

/**
 * Read environment variables from file.
 * https://github.com/motdotla/dotenv
 */
import { config } from "dotenv";

config({
  path: ".env.local",
});

/* Use process.env.PORT by default and fallback to port 3000 */
const PORT = process.env.PORT || 3000;

/**
 * Set webServer.url and use.baseURL with the location
 * of the WebServer respecting the correct set port
 */
const baseURL = `http://localhost:${PORT}`;

/**
 * See https://playwright.dev/docs/test-configuration.
 */
export default defineConfig({
  expect: {
    timeout: 240 * 1000,
  },
  /* Fail the build on CI if you accidentally left test.only in the source code. */
  forbidOnly: !!process.env.CI,
  /* Run tests in files in parallel */
  fullyParallel: true,

  /* Configure projects */
  projects: [
    {
      name: "e2e",
      testMatch: /e2e\/.*.test.ts/,
      use: {
        ...devices["Desktop Chrome"],
        // The sandbox ships one Chromium; point Playwright at it when set.
        ...(process.env.PW_CHROMIUM_PATH
          ? {
              launchOptions: { executablePath: process.env.PW_CHROMIUM_PATH },
            }
          : {}),
      },
    },

    // {
    //   name: 'firefox',
    //   use: { ...devices['Desktop Firefox'] },
    // },

    // {
    //   name: 'webkit',
    //   use: { ...devices['Desktop Safari'] },
    // },

    /* Test against mobile viewports. */
    // {
    //   name: 'Mobile Chrome',
    //   use: { ...devices['Pixel 5'] },
    // },
    // {
    //   name: 'Mobile Safari',
    //   use: { ...devices['iPhone 12'] },
    // },

    /* Test against branded browsers. */
    // {
    //   name: 'Microsoft Edge',
    //   use: { ...devices['Desktop Edge'], channel: 'msedge' },
    // },
    // {
    //   name: 'Google Chrome',
    //   use: { ...devices['Desktop Chrome'], channel: 'chrome' },
    // },
  ],
  /* Reporter to use. See https://playwright.dev/docs/test-reporters */
  reporter: process.env.CI ? "line" : "html",
  /* Retry on CI only */
  retries: 0,
  testDir: "./tests",

  /* Configure global timeout for each test */
  timeout: 240 * 1000, // 120 seconds
  /* Shared settings for all the projects below. See https://playwright.dev/docs/api/class-testoptions. */
  use: {
    /* Base URL to use in actions like `await page.goto('/')`. */
    baseURL,

    /* Collect trace when retrying the failed test. See https://playwright.dev/docs/trace-viewer */
    trace: "retain-on-failure",
  },

  /* Run your local dev server before starting the tests */
  webServer: [
    {
      // The app under test: the Next.js app by default, or any server command
      // (the oracle runs unchanged against the migrated app).
      command: process.env.E2E_SERVER_COMMAND ?? "pnpm dev",
      env: {
        // Next.js baseline only: @vercel/blob talks to the local fake below.
        BLOB_READ_WRITE_TOKEN: "vercel_blob_rw_fakestore_fakesecret",
        VERCEL_BLOB_API_URL: "http://localhost:3999",
      },
      reuseExistingServer: !process.env.CI,
      timeout: 120 * 1000,
      url: `${baseURL}/ping`,
    },
    {
      command: "node tests/support/fake-blob-server.mjs",
      reuseExistingServer: true,
      url: "http://localhost:3999/ping",
    },
  ],
  /* Limit workers to prevent browser crashes */
  workers: process.env.CI ? 2 : 2,
});
