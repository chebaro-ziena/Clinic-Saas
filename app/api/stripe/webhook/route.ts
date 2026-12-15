import Stripe from "stripe";
import { handleStripeEvent } from "@/features/billing/webhook";

/**
 * Stripe webhook. Verifies the signature against the raw body, then hands the
 * event to `handleStripeEvent` (idempotent via `claimStripeEvent`).
 * Local: `stripe listen --forward-to localhost:3000/api/stripe/webhook`.
 */
export async function POST(request: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  const signature = request.headers.get("stripe-signature");
  if (!secret) {
    console.error("[stripe] STRIPE_WEBHOOK_SECRET is not set");
    return new Response("Webhook not configured", { status: 500 });
  }
  if (!signature) return new Response("Missing signature", { status: 400 });

  const payload = await request.text();
  let event: Stripe.Event;
  try {
    // Signature checking is local: no API key or network call needed.
    event = Stripe.webhooks.constructEvent(payload, signature, secret);
  } catch {
    return new Response("Invalid signature", { status: 400 });
  }

  try {
    const outcome = await handleStripeEvent(event);
    return Response.json({ received: true, ...outcome });
  } catch (error) {
    console.error(`[stripe] failed to handle ${event.type} ${event.id}`, error);
    return new Response("Handler error", { status: 500 });
  }
}
