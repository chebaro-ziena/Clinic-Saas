import type { SubscriptionStatus } from "@/lib/generated/prisma/enums";
import { PLANS, TRIAL_PLAN, type Plan, type PlanId } from "./plans";

export type SubscriptionSnapshot = {
  status: SubscriptionStatus;
  priceId: string | null;
  currentPeriodEnd: Date | null;
  cancelAtPeriodEnd: boolean;
};

export type BillingAccess =
  | {
      state: "trial";
      active: true;
      plan: Plan;
      trialEndsAt: Date;
      daysLeft: number;
    }
  | {
      state: "subscribed";
      active: true;
      plan: Plan;
      /** Stripe-side trial (card on file) or a paid period. */
      status: "TRIALING" | "ACTIVE";
      periodEnd: Date | null;
      cancelAtPeriodEnd: boolean;
    }
  | { state: "past_due"; active: true; plan: Plan; periodEnd: Date | null }
  | { state: "inactive"; active: false; reason: "trial_ended" | "canceled" };

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Whether a clinic may use the dashboard and take bookings.
 *
 * - A live Stripe subscription (TRIALING/ACTIVE) wins, on the plan of its price.
 * - PAST_DUE stays usable while Stripe retries the card; Stripe cancels it
 *   when retries run out, and the webhook then turns access off.
 * - Otherwise the free trial (no card) applies until `trialEndsAt`.
 * Unknown prices fall back to Starter, the most restrictive plan.
 */
export const resolveAccess = (
  {
    trialEndsAt,
    subscription,
  }: { trialEndsAt: Date; subscription: SubscriptionSnapshot | null },
  now: Date,
  planOf: (priceId: string | null) => PlanId | null,
): BillingAccess => {
  if (subscription) {
    const plan = PLANS[planOf(subscription.priceId) ?? "starter"];
    if (
      subscription.status === "ACTIVE" ||
      subscription.status === "TRIALING"
    ) {
      return {
        state: "subscribed",
        active: true,
        plan,
        status: subscription.status,
        periodEnd: subscription.currentPeriodEnd,
        cancelAtPeriodEnd: subscription.cancelAtPeriodEnd,
      };
    }
    if (subscription.status === "PAST_DUE") {
      return {
        state: "past_due",
        active: true,
        plan,
        periodEnd: subscription.currentPeriodEnd,
      };
    }
  }
  if (trialEndsAt > now) {
    return {
      state: "trial",
      active: true,
      plan: PLANS[TRIAL_PLAN],
      trialEndsAt,
      daysLeft: Math.ceil((trialEndsAt.getTime() - now.getTime()) / DAY_MS),
    };
  }
  return {
    state: "inactive",
    active: false,
    reason: subscription?.status === "CANCELED" ? "canceled" : "trial_ended",
  };
};

/** Limits that apply now. Inactive clinics are blocked anyway; Starter is the floor. */
export const limitsOf = (access: BillingAccess): Plan =>
  access.active ? access.plan : PLANS.starter;

/** Maps a Stripe subscription status onto ours. Anything unknown counts as not paying. */
export const mapStripeStatus = (status: string): SubscriptionStatus => {
  switch (status) {
    case "trialing":
      return "TRIALING";
    case "active":
      return "ACTIVE";
    case "past_due":
      return "PAST_DUE";
    case "incomplete":
      return "INCOMPLETE";
    default:
      // canceled, unpaid (retries exhausted), incomplete_expired, paused
      return "CANCELED";
  }
};
