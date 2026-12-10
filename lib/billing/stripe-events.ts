import "server-only";
import type { TxClient } from "@/lib/db/tenant";

type StripeEventRef = { id: string; type: string };

/**
 * Webhook de-duplication. Call inside the same transaction that applies the
 * event's effects (use `withSystem`). Returns false if the event was already
 * processed, in which case the handler must do nothing and still respond 200.
 * Stripe retries webhooks, so this is what prevents double fulfilment.
 */
export const claimStripeEvent = async (
  tx: TxClient,
  event: StripeEventRef,
): Promise<boolean> => {
  const inserted = await tx.$executeRaw`
    INSERT INTO "ProcessedStripeEvent" ("id", "type")
    VALUES (${event.id}, ${event.type})
    ON CONFLICT ("id") DO NOTHING`;
  return inserted === 1;
};
