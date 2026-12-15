import { describe, expect, it } from "vitest";
import {
  limitsOf,
  mapStripeStatus,
  resolveAccess,
  type SubscriptionSnapshot,
} from "./access";
import { planForPrice, priceIdFor, PLANS } from "./plans";

const now = new Date("2026-12-15T12:00:00Z");
const days = (n: number) => new Date(now.getTime() + n * 24 * 60 * 60 * 1000);
const env = { STRIPE_PRICE_STARTER: "price_s", STRIPE_PRICE_PRO: "price_p" };
const planOf = (priceId: string | null) => planForPrice(priceId, env);

const sub = (
  overrides: Partial<SubscriptionSnapshot>,
): SubscriptionSnapshot => ({
  status: "ACTIVE",
  priceId: "price_p",
  currentPeriodEnd: days(30),
  cancelAtPeriodEnd: false,
  ...overrides,
});

describe("resolveAccess", () => {
  it("gives a running free trial the Pro plan and counts days left", () => {
    const access = resolveAccess(
      { trialEndsAt: days(3.5), subscription: null },
      now,
      planOf,
    );
    expect(access).toMatchObject({ state: "trial", active: true, daysLeft: 4 });
    expect(access.active && access.plan.id).toBe("pro");
  });

  it("turns access off when the trial ends without a subscription", () => {
    expect(
      resolveAccess({ trialEndsAt: days(-1), subscription: null }, now, planOf),
    ).toEqual({
      state: "inactive",
      active: false,
      reason: "trial_ended",
    });
  });

  it("uses the subscribed plan, even during the free trial", () => {
    const access = resolveAccess(
      { trialEndsAt: days(5), subscription: sub({ priceId: "price_s" }) },
      now,
      planOf,
    );
    expect(access).toMatchObject({ state: "subscribed", status: "ACTIVE" });
    expect(access.active && access.plan.id).toBe("starter");
  });

  it("treats a Stripe-side trial as subscribed", () => {
    const access = resolveAccess(
      { trialEndsAt: days(-1), subscription: sub({ status: "TRIALING" }) },
      now,
      planOf,
    );
    expect(access).toMatchObject({ state: "subscribed", status: "TRIALING" });
  });

  it("keeps a past-due clinic usable while Stripe retries", () => {
    const access = resolveAccess(
      { trialEndsAt: days(-30), subscription: sub({ status: "PAST_DUE" }) },
      now,
      planOf,
    );
    expect(access).toMatchObject({ state: "past_due", active: true });
  });

  it("says canceled once a subscription ends after the trial", () => {
    expect(
      resolveAccess(
        { trialEndsAt: days(-30), subscription: sub({ status: "CANCELED" }) },
        now,
        planOf,
      ),
    ).toMatchObject({ active: false, reason: "canceled" });
  });

  it("falls back to the free trial while checkout is incomplete or after cancelling early", () => {
    for (const status of ["INCOMPLETE", "CANCELED"] as const) {
      expect(
        resolveAccess(
          { trialEndsAt: days(2), subscription: sub({ status }) },
          now,
          planOf,
        ).state,
      ).toBe("trial");
    }
  });

  it("puts unknown prices on Starter", () => {
    const access = resolveAccess(
      { trialEndsAt: days(-1), subscription: sub({ priceId: "price_old" }) },
      now,
      planOf,
    );
    expect(access.active && access.plan.id).toBe("starter");
  });
});

describe("limitsOf", () => {
  it("uses the plan when active and Starter otherwise", () => {
    const trial = resolveAccess(
      { trialEndsAt: days(1), subscription: null },
      now,
      planOf,
    );
    const ended = resolveAccess(
      { trialEndsAt: days(-1), subscription: null },
      now,
      planOf,
    );
    expect(limitsOf(trial)).toBe(PLANS.pro);
    expect(limitsOf(ended)).toBe(PLANS.starter);
  });
});

describe("mapStripeStatus", () => {
  it.each([
    ["trialing", "TRIALING"],
    ["active", "ACTIVE"],
    ["past_due", "PAST_DUE"],
    ["incomplete", "INCOMPLETE"],
    ["canceled", "CANCELED"],
    ["unpaid", "CANCELED"],
    ["incomplete_expired", "CANCELED"],
    ["paused", "CANCELED"],
    ["something_new", "CANCELED"],
  ])("%s -> %s", (stripe, ours) => {
    expect(mapStripeStatus(stripe)).toBe(ours);
  });
});

describe("plans", () => {
  it("maps prices both ways and ignores unset env", () => {
    expect(priceIdFor("pro", env)).toBe("price_p");
    expect(priceIdFor("pro", {})).toBeNull();
    expect(planForPrice("price_s", env)).toBe("starter");
    expect(planForPrice(null, env)).toBeNull();
    expect(planForPrice("price_x", env)).toBeNull();
  });
});
