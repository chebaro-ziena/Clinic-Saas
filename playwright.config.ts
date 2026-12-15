import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.E2E_PORT ?? 3100);
const dbHost = process.env.TEST_DB_HOST ?? "localhost:5434";

/**
 * Stripe settings for the e2e server. No secret key, so nothing calls Stripe;
 * tests sign webhook payloads with this test-only secret.
 */
export const e2eStripe = {
  webhookSecret: "whsec_e2e_test_only",
  prices: { starter: "price_e2e_starter", pro: "price_e2e_pro" },
};

/** Test-only secret for the reminders cron route. */
export const e2eCronSecret = "cron_e2e_test_only";

/** E2E tests run against a production server wired to the test database. */
export const e2eDatabase = {
  app: `postgresql://clinic_app:clinic_app@${dbHost}/clinic_saas_test?schema=public`,
  owner: `postgresql://clinic:clinic@${dbHost}/clinic_saas_test?schema=public`,
};

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: `http://localhost:${port}`,
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    // Production build: closest to real use, and it can run next to `pnpm dev`.
    command: `pnpm build && pnpm exec next start --port ${port}`,
    url: `http://localhost:${port}`,
    reuseExistingServer: !process.env.CI,
    timeout: 300_000,
    env: {
      DATABASE_URL: e2eDatabase.app,
      AUTH_SECRET: process.env.AUTH_SECRET ?? "e2e-secret",
      AUTH_URL: `http://localhost:${port}`,
      NEXT_PUBLIC_APP_URL: `http://localhost:${port}`,
      AUTH_RESEND_KEY: "",
      STRIPE_SECRET_KEY: "",
      STRIPE_WEBHOOK_SECRET: e2eStripe.webhookSecret,
      STRIPE_PRICE_STARTER: e2eStripe.prices.starter,
      STRIPE_PRICE_PRO: e2eStripe.prices.pro,
      CRON_SECRET: e2eCronSecret,
    },
  },
});
