import { describe, expect, it } from "vitest";
import { PLANS } from "@/lib/billing/plans";
import { accessBadge } from "./format";

describe("accessBadge", () => {
  it("shows days left in a trial", () => {
    expect(
      accessBadge({
        state: "trial",
        active: true,
        plan: PLANS.starter,
        trialEndsAt: new Date(),
        daysLeft: 3,
      }),
    ).toEqual({ label: "Trial · 3d left", variant: "secondary" });
  });

  it("names the plan of a subscription and flags trialing and past due", () => {
    const base = { active: true, plan: PLANS.pro, periodEnd: null } as const;
    expect(
      accessBadge({
        ...base,
        state: "subscribed",
        status: "ACTIVE",
        cancelAtPeriodEnd: false,
      }).label,
    ).toBe(PLANS.pro.name);
    expect(
      accessBadge({
        ...base,
        state: "subscribed",
        status: "TRIALING",
        cancelAtPeriodEnd: false,
      }).label,
    ).toBe(`${PLANS.pro.name} · trialing`);
    expect(accessBadge({ ...base, state: "past_due" }).variant).toBe(
      "destructive",
    );
  });

  it("explains why a clinic is inactive", () => {
    expect(
      accessBadge({ state: "inactive", active: false, reason: "trial_ended" })
        .label,
    ).toBe("Trial ended");
    expect(
      accessBadge({ state: "inactive", active: false, reason: "canceled" })
        .label,
    ).toBe("Canceled");
  });
});
