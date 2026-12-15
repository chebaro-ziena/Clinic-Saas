import "server-only";
import { getClinicNotificationEmails } from "@/features/booking/service";
import { appUrl } from "@/lib/app-url";
import { parseStripeEvent } from "@/lib/billing/events";
import {
  applySubscriptionChange,
  claimCustomerEvent,
} from "@/lib/billing/service";
import { toClinicId } from "@/lib/db/tenant";
import { sendEmail } from "@/lib/email/send";
import { PaymentFailedEmail } from "@/lib/email/templates/payment-failed";

export type WebhookOutcome = { handled: string; result: string };

/**
 * Handles a verified Stripe event. Subscription state changes only here
 * (rule 5). Throws on malformed data, so the route answers 500 and Stripe retries.
 */
export const handleStripeEvent = async (
  raw: unknown,
): Promise<WebhookOutcome> => {
  const event = parseStripeEvent(raw);
  switch (event.kind) {
    case "subscription":
      return {
        handled: event.change.eventType,
        result: await applySubscriptionChange(event.change),
      };
    case "payment_failed": {
      const clinic = await claimCustomerEvent(event);
      if (!clinic) return { handled: event.eventType, result: "skipped" };
      const owners = await getClinicNotificationEmails(
        toClinicId(clinic.clinicId),
      );
      for (const to of owners) {
        try {
          await sendEmail({
            to,
            subject: `Payment failed for ${clinic.clinicName}`,
            react: PaymentFailedEmail({
              clinicName: clinic.clinicName,
              billingUrl: `${appUrl()}/dashboard/billing`,
            }),
            idempotencyKey: `payment-failed/${event.eventId}/${to}`,
          });
        } catch (error) {
          // The event is already claimed; a failed email must not make Stripe retry.
          console.error("[billing] payment-failed email failed", error);
        }
      }
      return { handled: event.eventType, result: "notified" };
    }
    case "ignored":
      return { handled: event.eventType, result: "ignored" };
  }
};
