import { describe, expect, it } from "vitest";
import { parseStripeEvent } from "./events";

const subscriptionEvent = (
  type: string,
  object: Record<string, unknown> = {},
) => ({
  id: "evt_1",
  type,
  created: 1_765_800_000,
  data: {
    object: {
      id: "sub_1",
      customer: "cus_1",
      status: "active",
      cancel_at_period_end: false,
      items: {
        data: [{ price: { id: "price_p" }, current_period_end: 1_768_000_000 }],
      },
      ...object,
    },
  },
});

describe("parseStripeEvent", () => {
  it("normalizes subscription events", () => {
    expect(
      parseStripeEvent(subscriptionEvent("customer.subscription.updated")),
    ).toEqual({
      kind: "subscription",
      change: {
        eventId: "evt_1",
        eventType: "customer.subscription.updated",
        createdAt: new Date(1_765_800_000_000),
        customerId: "cus_1",
        subscriptionId: "sub_1",
        status: "ACTIVE",
        priceId: "price_p",
        currentPeriodEnd: new Date(1_768_000_000_000),
        cancelAtPeriodEnd: false,
      },
    });
  });

  it("accepts an expanded customer and maps statuses", () => {
    const parsed = parseStripeEvent(
      subscriptionEvent("customer.subscription.deleted", {
        customer: { id: "cus_2" },
        status: "canceled",
      }),
    );
    expect(parsed.kind === "subscription" && parsed.change).toMatchObject({
      customerId: "cus_2",
      status: "CANCELED",
    });
  });

  it("reads failed invoice payments", () => {
    expect(
      parseStripeEvent({
        id: "evt_2",
        type: "invoice.payment_failed",
        created: 1,
        data: { object: { id: "in_1", customer: "cus_1" } },
      }),
    ).toEqual({
      kind: "payment_failed",
      eventId: "evt_2",
      eventType: "invoice.payment_failed",
      customerId: "cus_1",
    });
  });

  it("ignores events we don't act on", () => {
    expect(
      parseStripeEvent({
        id: "evt_3",
        type: "charge.succeeded",
        created: 1,
        data: { object: {} },
      }),
    ).toEqual({ kind: "ignored", eventType: "charge.succeeded" });
  });

  it("rejects a handled event with an unexpected shape", () => {
    expect(() =>
      parseStripeEvent(
        subscriptionEvent("customer.subscription.updated", { items: null }),
      ),
    ).toThrow();
  });
});
