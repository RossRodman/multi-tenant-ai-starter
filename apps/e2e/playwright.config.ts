import { defineConfig, devices } from "@playwright/test";

import { env } from "./src/env";

const SCREENSHOT_VIEWPORT = { width: 1440, height: 900 };

export default defineConfig({
  workers: 1,
  retries: 0,
  fullyParallel: false,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: env.appUrl,
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "flows",
      testMatch: "flows/*.spec.ts",
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "screenshots",
      testMatch: "screenshots.spec.ts",
      use: { ...devices["Desktop Chrome"], viewport: SCREENSHOT_VIEWPORT, deviceScaleFactor: 1 },
    },
  ],
  webServer: {
    command: "yarn workspace @repo/web start",
    url: `${env.appUrl}/api/health`,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
    env: {
      SMTP_URL: process.env.SMTP_URL ?? "smtp://127.0.0.1:54325",
      MAIL_FROM: process.env.MAIL_FROM ?? "Tenantry <no-reply@localhost>",
      STRIPE_SECRET_KEY: env.stripeSecretKey ?? "sk_test_e2e_unset",
      STRIPE_WEBHOOK_SECRET: env.stripeWebhookSecret,
    },
  },
});
