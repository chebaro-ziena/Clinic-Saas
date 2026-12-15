import "server-only";
import { appUrl } from "@/lib/app-url";
import { getClinicBilling, linkStripeCustomer } from "@/lib/billing/service";
import { getStripe } from "@/lib/billing/stripe";
import { runIdempotent } from "@/lib/db/idempotency";
import { withTenant, type ClinicId } from "@/lib/db/tenant";
import type { PlanId } from "@/lib/billing/plans";

type BillingActor = {
  clinicId: ClinicId;
  userId: string;
  clinicName: string;
  email: string | null;
};

/** Stripe only accepts a trial end at least 48 hours ahead. */
const MIN_TRIAL_MS = 48 * 60 * 60 * 1000;
const BILLING_URL = () => `${appUrl()}/dashboard/billing`;

/** The clinic's Stripe customer, created on first use. */
export const ensureStripeCustomer = async (actor: BillingActor) => {
  const { subscription } = await getClinicBilling(actor.clinicId);
  if (subscription) return subscription.stripeCustomerId;
  const customer = await getStripe().customers.create(
    {
      name: actor.clinicName,
      email: actor.email ?? undefined,
      metadata: { clinicId: actor.clinicId },
    },
    // Two quick clicks create one customer, not two.
    { idempotencyKey: `customer-${actor.clinicId}` },
  );
  return linkStripeCustomer(actor, customer.id);
};

/**
 * Creates a Checkout Session for a plan, exactly once per idempotency key
 * (rule 5): a retry with the same key gets the same session URL back, and the
 * key is also Stripe's Idempotency-Key. Remaining free-trial days carry over
 * as a Stripe trial, so subscribing early doesn't cost those days.
 * Nothing about the subscription is stored here; webhooks do that.
 */
export const createCheckoutSession = async (
  actor: BillingActor,
  {
    plan,
    priceId,
    idempotencyKey,
  }: { plan: PlanId; priceId: string; idempotencyKey: string },
  now = new Date(),
): Promise<string> => {
  const customerId = await ensureStripeCustomer(actor);
  const { trialEndsAt } = await getClinicBilling(actor.clinicId);
  const keepTrial = trialEndsAt.getTime() - now.getTime() > MIN_TRIAL_MS;

  const { url } = await withTenant(
    actor,
    (tx) =>
      runIdempotent({
        tx,
        clinicId: actor.clinicId,
        key: idempotencyKey,
        scope: "billing.checkout",
        request: { plan, priceId },
        work: async () => {
          const session = await getStripe().checkout.sessions.create(
            {
              mode: "subscription",
              customer: customerId,
              client_reference_id: actor.clinicId,
              line_items: [{ price: priceId, quantity: 1 }],
              allow_promotion_codes: true,
              subscription_data: keepTrial
                ? { trial_end: Math.floor(trialEndsAt.getTime() / 1000) }
                : undefined,
              success_url: `${BILLING_URL()}?checkout=success`,
              cancel_url: `${BILLING_URL()}?checkout=cancelled`,
            },
            { idempotencyKey },
          );
          if (!session.url) throw new Error("Stripe returned no checkout URL.");
          return { url: session.url };
        },
      }),
    // Holds the transaction across one Stripe call.
    { timeout: 20_000 },
  );
  return url;
};

/** A Customer Portal session (change plan, card, cancel) for the clinic. */
export const createPortalSession = async (clinicId: ClinicId) => {
  const { subscription } = await getClinicBilling(clinicId);
  if (!subscription) return null;
  const session = await getStripe().billingPortal.sessions.create({
    customer: subscription.stripeCustomerId,
    return_url: BILLING_URL(),
  });
  return session.url;
};
