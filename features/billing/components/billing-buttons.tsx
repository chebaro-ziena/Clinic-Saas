"use client";

import { useLocalizedActionState, useMessages } from "@/lib/i18n/client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { SubmitButton } from "@/components/forms/submit-button";
import { useActionToast } from "@/hooks/use-action-toast";
import { idleState } from "@/lib/actions/action-state";
import type { PlanId } from "@/lib/billing/plans";
import { openBillingPortalAction, startCheckoutAction } from "../actions";

type CheckoutButtonProps = { plan: PlanId; label: string; primary?: boolean };

/** Starts Stripe Checkout. One idempotency key per page visit (rule 5). */
export const CheckoutButton = ({
  plan,
  label,
  primary,
}: CheckoutButtonProps) => {
  const [state, formAction] = useLocalizedActionState(
    startCheckoutAction,
    idleState,
  );
  const { t } = useMessages();
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  useActionToast(state);
  return (
    <form action={formAction}>
      <input type="hidden" name="plan" value={plan} />
      <input type="hidden" name="idempotencyKey" value={idempotencyKey} />
      <SubmitButton
        className="w-full"
        variant={primary ? "default" : "outline"}
        pendingLabel={t.dash.billing.openingStripe}
      >
        {label}
      </SubmitButton>
    </form>
  );
};

export const PortalButton = () => {
  const [state, formAction] = useLocalizedActionState(
    () => openBillingPortalAction(),
    idleState,
  );
  const { t } = useMessages();
  useActionToast(state);
  return (
    <form action={formAction}>
      <SubmitButton
        variant="outline"
        pendingLabel={t.dash.billing.openingStripe}
      >
        {t.dash.billing.manage}
      </SubmitButton>
    </form>
  );
};

const REFRESH_MS = 3000;
const MAX_REFRESHES = 10;

/**
 * After Checkout, the subscription only becomes active when Stripe's webhook
 * arrives (rule 5). Re-renders the page a few times so it shows up on its own.
 */
export const AwaitSubscription = () => {
  const router = useRouter();
  useEffect(() => {
    let count = 0;
    const timer = setInterval(() => {
      count += 1;
      router.refresh();
      if (count >= MAX_REFRESHES) clearInterval(timer);
    }, REFRESH_MS);
    return () => clearInterval(timer);
  }, [router]);
  return null;
};
