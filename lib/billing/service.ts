import "server-only";
import { cache } from "react";
import {
  withSystem,
  withTenant,
  type ClinicId,
  type TxClient,
} from "@/lib/db/tenant";
import { claimStripeEvent } from "./stripe-events";
import { resolveAccess, type BillingAccess } from "./access";
import type { SubscriptionChange } from "./events";
import { planForPrice } from "./plans";

const SUBSCRIPTION_SELECT = {
  stripeCustomerId: true,
  stripeSubscriptionId: true,
  status: true,
  stripePriceId: true,
  currentPeriodEnd: true,
  cancelAtPeriodEnd: true,
} as const;

/**
 * Raw billing state of a clinic: trial end and the Stripe subscription row.
 * Takes the caller's transaction, so checks can share one connection.
 */
export const loadClinicBilling = async (tx: TxClient, clinicId: ClinicId) => {
  const clinic = await tx.clinic.findFirstOrThrow({
    where: { id: clinicId },
    select: { trialEndsAt: true },
  });
  const subscription = await tx.subscription.findUnique({
    where: { clinicId },
    select: SUBSCRIPTION_SELECT,
  });
  return { trialEndsAt: clinic.trialEndsAt, subscription };
};

export const getClinicBilling = (clinicId: ClinicId) =>
  withTenant({ clinicId }, (tx) => loadClinicBilling(tx, clinicId));

export type ClinicBilling = Awaited<ReturnType<typeof loadClinicBilling>>;

export const accessFromBilling = (
  { trialEndsAt, subscription }: ClinicBilling,
  now = new Date(),
): BillingAccess =>
  resolveAccess(
    {
      trialEndsAt,
      subscription: subscription && {
        status: subscription.status,
        priceId: subscription.stripePriceId,
        currentPeriodEnd: subscription.currentPeriodEnd,
        cancelAtPeriodEnd: subscription.cancelAtPeriodEnd,
      },
    },
    now,
    (priceId) => planForPrice(priceId),
  );

/** Billing access for the current request (deduplicated per request). */
export const getBillingAccess = cache(
  async (clinicId: ClinicId): Promise<BillingAccess> =>
    accessFromBilling(await getClinicBilling(clinicId)),
);

/**
 * Links a Stripe customer to the clinic. Only the customer mapping is stored;
 * the row starts INCOMPLETE (no access) and only webhooks change its status.
 * Returns the customer id now linked to the clinic (the first one wins).
 */
export const linkStripeCustomer = (
  { clinicId, userId }: { clinicId: ClinicId; userId: string },
  stripeCustomerId: string,
) =>
  withTenant({ clinicId, userId }, async (tx) => {
    await tx.$executeRaw`
      INSERT INTO "Subscription" ("id", "clinicId", "stripeCustomerId", "updatedAt")
      VALUES (${`sub_${clinicId}`}, ${clinicId}, ${stripeCustomerId}, now())
      ON CONFLICT ("clinicId") DO NOTHING`;
    const row = await tx.subscription.findUniqueOrThrow({
      where: { clinicId },
      select: { stripeCustomerId: true },
    });
    return row.stripeCustomerId;
  });

export type ApplyResult =
  "applied" | "duplicate" | "stale" | "unknown_customer" | "other_subscription";

const isLive = (status: string) =>
  status === "ACTIVE" || status === "TRIALING" || status === "PAST_DUE";

/**
 * Applies a subscription webhook event. Runs in one transaction with the event
 * claim (rule 5), so a retried or duplicated event changes nothing.
 * - Events older than the last applied one are ignored (out-of-order delivery).
 * - An event about another, non-live subscription of the same customer can't
 *   overwrite the live one (e.g. a late "deleted" for a replaced subscription).
 */
export const applySubscriptionChange = (change: SubscriptionChange) =>
  withSystem(async (tx): Promise<ApplyResult> => {
    if (
      !(await claimStripeEvent(tx, {
        id: change.eventId,
        type: change.eventType,
      }))
    ) {
      return "duplicate";
    }
    const row = await tx.subscription.findUnique({
      where: { stripeCustomerId: change.customerId },
      select: {
        id: true,
        stripeSubscriptionId: true,
        status: true,
        lastEventAt: true,
      },
    });
    if (!row) return "unknown_customer";
    if (row.lastEventAt && change.createdAt < row.lastEventAt) return "stale";
    if (
      row.stripeSubscriptionId &&
      row.stripeSubscriptionId !== change.subscriptionId &&
      isLive(row.status) &&
      !isLive(change.status)
    ) {
      return "other_subscription";
    }
    await tx.subscription.update({
      where: { id: row.id },
      data: {
        stripeSubscriptionId: change.subscriptionId,
        status: change.status,
        stripePriceId: change.priceId,
        currentPeriodEnd: change.currentPeriodEnd,
        cancelAtPeriodEnd: change.cancelAtPeriodEnd,
        lastEventAt: change.createdAt,
      },
    });
    return "applied";
  });

/**
 * Claims a webhook event that only triggers a side effect (e.g. an email) and
 * returns the clinic it belongs to, or null if already handled or unknown.
 */
export const claimCustomerEvent = (event: {
  eventId: string;
  eventType: string;
  customerId: string;
}) =>
  withSystem(async (tx) => {
    if (
      !(await claimStripeEvent(tx, {
        id: event.eventId,
        type: event.eventType,
      }))
    ) {
      return null;
    }
    const row = await tx.subscription.findUnique({
      where: { stripeCustomerId: event.customerId },
      select: { clinicId: true, clinic: { select: { name: true } } },
    });
    return row ? { clinicId: row.clinicId, clinicName: row.clinic.name } : null;
  });
