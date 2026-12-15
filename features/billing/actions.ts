"use server";

import { redirect } from "next/navigation";
import Stripe from "stripe";
import { errorState, type ActionState } from "@/lib/actions/action-state";
import { requirePermission, requireUser } from "@/lib/auth/guards";
import { priceIdFor } from "@/lib/billing/plans";
import { isStripeConfigured } from "@/lib/billing/stripe";
import { checkoutSchema } from "./schemas";
import { createCheckoutSession, createPortalSession } from "./service";

const NOT_CONFIGURED =
  "Billing isn't set up on this server yet (Stripe keys and prices are missing).";

const stripeMessage = (error: unknown) => {
  console.error("[billing] Stripe request failed", error);
  return error instanceof Stripe.errors.StripeError
    ? `Stripe: ${error.message}`
    : "Couldn't reach Stripe. Try again in a moment.";
};

/** Owner picks a plan: create a Checkout Session and send them to Stripe. */
export const startCheckoutAction = async (
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> => {
  const member = await requirePermission("billing.manage", {
    allowInactive: true,
  });
  const parsed = checkoutSchema.safeParse({
    plan: formData.get("plan"),
    idempotencyKey: formData.get("idempotencyKey"),
  });
  if (!parsed.success) return errorState("Pick a plan and try again.");
  const priceId = priceIdFor(parsed.data.plan);
  if (!isStripeConfigured() || !priceId) return errorState(NOT_CONFIGURED);
  if (
    member.billing.state === "subscribed" ||
    member.billing.state === "past_due"
  ) {
    return errorState(
      "You already have a subscription. Use Manage billing to change plans.",
    );
  }

  const user = await requireUser();
  let url: string;
  try {
    url = await createCheckoutSession(
      {
        clinicId: member.clinicId,
        userId: member.userId,
        clinicName: member.clinic.name,
        email: user.email,
      },
      {
        plan: parsed.data.plan,
        priceId,
        idempotencyKey: parsed.data.idempotencyKey,
      },
    );
  } catch (error) {
    return errorState(stripeMessage(error));
  }
  redirect(url);
};

/** Opens the Stripe Customer Portal (change plan or card, cancel, invoices). */
export const openBillingPortalAction = async (): Promise<ActionState> => {
  const member = await requirePermission("billing.manage", {
    allowInactive: true,
  });
  if (!isStripeConfigured()) return errorState(NOT_CONFIGURED);
  let url: string | null;
  try {
    url = await createPortalSession(member.clinicId);
  } catch (error) {
    return errorState(stripeMessage(error));
  }
  if (!url) return errorState("Choose a plan first.");
  redirect(url);
};
