import { z } from "zod";
import type { SubscriptionStatus } from "@/lib/generated/prisma/enums";
import { mapStripeStatus } from "./access";

/** The parts of a Stripe event we use. Validated, so no casts on webhook data. */
const eventSchema = z.object({
  id: z.string(),
  type: z.string(),
  created: z.number(),
  data: z.object({ object: z.unknown() }),
});

const expandable = z.union([z.string(), z.object({ id: z.string() })]);
const idOf = (value: z.infer<typeof expandable>) =>
  typeof value === "string" ? value : value.id;

const subscriptionSchema = z.object({
  id: z.string(),
  customer: expandable,
  status: z.string(),
  cancel_at_period_end: z.boolean(),
  items: z.object({
    data: z.array(
      z.object({
        price: z.object({ id: z.string() }),
        current_period_end: z.number(),
      }),
    ),
  }),
});

const invoiceSchema = z.object({
  id: z.string(),
  customer: expandable,
});

export const SUBSCRIPTION_EVENTS = [
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "customer.subscription.paused",
  "customer.subscription.resumed",
] as const;

export type SubscriptionChange = {
  eventId: string;
  eventType: string;
  createdAt: Date;
  customerId: string;
  subscriptionId: string;
  status: SubscriptionStatus;
  priceId: string | null;
  currentPeriodEnd: Date | null;
  cancelAtPeriodEnd: boolean;
};

export type ParsedStripeEvent =
  | { kind: "subscription"; change: SubscriptionChange }
  | {
      kind: "payment_failed";
      eventId: string;
      eventType: string;
      customerId: string;
    }
  | { kind: "ignored"; eventType: string };

const fromUnix = (seconds: number) => new Date(seconds * 1000);

const isSubscriptionEvent = (type: string) =>
  SUBSCRIPTION_EVENTS.some((name) => name === type);

/**
 * Turns a verified Stripe event into what the app acts on. Throws if an event
 * we handle doesn't have the expected shape (so Stripe retries it and it shows
 * up in logs, instead of being silently dropped).
 */
export const parseStripeEvent = (raw: unknown): ParsedStripeEvent => {
  const event = eventSchema.parse(raw);
  if (isSubscriptionEvent(event.type)) {
    const subscription = subscriptionSchema.parse(event.data.object);
    const item = subscription.items.data[0];
    return {
      kind: "subscription",
      change: {
        eventId: event.id,
        eventType: event.type,
        createdAt: fromUnix(event.created),
        customerId: idOf(subscription.customer),
        subscriptionId: subscription.id,
        status: mapStripeStatus(subscription.status),
        priceId: item?.price.id ?? null,
        currentPeriodEnd: item ? fromUnix(item.current_period_end) : null,
        cancelAtPeriodEnd: subscription.cancel_at_period_end,
      },
    };
  }
  if (event.type === "invoice.payment_failed") {
    const invoice = invoiceSchema.parse(event.data.object);
    return {
      kind: "payment_failed",
      eventId: event.id,
      eventType: event.type,
      customerId: idOf(invoice.customer),
    };
  }
  return { kind: "ignored", eventType: event.type };
};
