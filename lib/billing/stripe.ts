import "server-only";
import Stripe from "stripe";

let client: Stripe | null = null;

/** True when the Stripe secret key is configured (`STRIPE_SECRET_KEY`). */
export const isStripeConfigured = () => Boolean(process.env.STRIPE_SECRET_KEY);

/** Shared Stripe client. Throws if `STRIPE_SECRET_KEY` is missing. */
export const getStripe = (): Stripe => {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("STRIPE_SECRET_KEY is not set.");
  client ??= new Stripe(key);
  return client;
};
