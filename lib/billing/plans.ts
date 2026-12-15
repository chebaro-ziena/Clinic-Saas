export type PlanId = "starter" | "pro";

export type Plan = {
  id: PlanId;
  name: string;
  description: string;
  /** Doctor profiles (bookable calendars). */
  maxDoctors: number;
  /** Team members with a login, including the owner. */
  maxMembers: number;
};

export const PLANS: Record<PlanId, Plan> = {
  starter: {
    id: "starter",
    name: "Starter",
    description: "A solo practice with a small front desk.",
    maxDoctors: 1,
    maxMembers: 3,
  },
  pro: {
    id: "pro",
    name: "Pro",
    description: "Multi-doctor clinics with a full team.",
    maxDoctors: 10,
    maxMembers: 25,
  },
};

export const PLAN_IDS = ["starter", "pro"] as const satisfies readonly PlanId[];

export const TRIAL_DAYS = 14;
/** The free trial includes everything, so clinics can try multi-doctor setups. */
export const TRIAL_PLAN: PlanId = "pro";

type Env = Partial<Record<string, string | undefined>>;

const PRICE_ENV: Record<PlanId, string> = {
  starter: "STRIPE_PRICE_STARTER",
  pro: "STRIPE_PRICE_PRO",
};

/** Stripe Price id configured for a plan (`STRIPE_PRICE_*`), if any. */
export const priceIdFor = (
  plan: PlanId,
  env: Env = process.env,
): string | null => env[PRICE_ENV[plan]] || null;

/** Plan for a Stripe Price id, or null if it isn't one of ours. */
export const planForPrice = (
  priceId: string | null,
  env: Env = process.env,
): PlanId | null => {
  if (!priceId) return null;
  return PLAN_IDS.find((plan) => priceIdFor(plan, env) === priceId) ?? null;
};
