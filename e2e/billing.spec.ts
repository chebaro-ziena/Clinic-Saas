import { randomUUID } from "node:crypto";
import { expect, test, type APIRequestContext } from "@playwright/test";
import Stripe from "stripe";
import { e2eStripe } from "../playwright.config";
import { seedClinic, type SeededClinic } from "./seed";

let clinic: SeededClinic;
let customerId: string;

test.beforeEach(async ({ context, baseURL }) => {
  customerId = `cus_e2e_${randomUUID()}`;
  clinic = await seedClinic({ trialEnded: true, stripeCustomerId: customerId });
  await context.addCookies([
    {
      name: "authjs.session-token",
      value: clinic.sessionToken,
      url: baseURL,
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);
});

const subscriptionEvent = (eventId: string) =>
  JSON.stringify({
    id: eventId,
    object: "event",
    type: "customer.subscription.created",
    created: Math.floor(Date.now() / 1000),
    data: {
      object: {
        id: `sub_e2e_${randomUUID()}`,
        object: "subscription",
        customer: customerId,
        status: "active",
        cancel_at_period_end: false,
        items: {
          data: [
            {
              price: { id: e2eStripe.prices.pro },
              current_period_end: Math.floor(Date.now() / 1000) + 30 * 86_400,
            },
          ],
        },
      },
    },
  });

const postWebhook = (
  request: APIRequestContext,
  payload: string,
  secret = e2eStripe.webhookSecret,
) =>
  request.post("/api/stripe/webhook", {
    data: payload,
    headers: {
      "content-type": "application/json",
      "stripe-signature": Stripe.webhooks.generateTestHeaderString({
        payload,
        secret,
      }),
    },
  });

test("an expired trial pauses the dashboard and booking until Stripe confirms a plan", async ({
  page,
  request,
}) => {
  await page.goto("/dashboard/appointments");
  await expect(page).toHaveURL(/\/dashboard\/billing$/);
  await expect(page.getByText("Your free trial has ended")).toBeVisible();
  // No Stripe secret key on the e2e server, so checkout is unavailable.
  await expect(page.getByText("Billing isn't set up")).toBeVisible();

  await page.goto(`/c/${clinic.slug}`);
  await expect(
    page.getByText("isn't taking online bookings right now"),
  ).toBeVisible();

  // Forged signature: rejected, nothing changes.
  const forged = await postWebhook(
    request,
    subscriptionEvent(`evt_${randomUUID()}`),
    "whsec_wrong",
  );
  expect(forged.status()).toBe(400);

  const payload = subscriptionEvent(`evt_${randomUUID()}`);
  const first = await postWebhook(request, payload);
  expect(first.status()).toBe(200);
  expect(await first.json()).toMatchObject({ result: "applied" });
  // Stripe retries: the same event changes nothing.
  const retry = await postWebhook(request, payload);
  expect(await retry.json()).toMatchObject({ result: "duplicate" });

  await page.goto("/dashboard/billing");
  await expect(page.getByText("Pro plan")).toBeVisible();
  await page.goto("/dashboard/appointments");
  await expect(page).toHaveURL(/\/dashboard\/appointments$/);
  await page.goto(`/c/${clinic.slug}`);
  await expect(page.getByText("Consultation")).toBeVisible();
});
