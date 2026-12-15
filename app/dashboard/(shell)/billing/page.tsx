import { format } from "date-fns";
import { CheckIcon } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  AwaitSubscription,
  CheckoutButton,
  PortalButton,
} from "@/features/billing/components/billing-buttons";
import { requireClinicMember } from "@/lib/auth/guards";
import { can } from "@/lib/auth/permissions";
import type { BillingAccess } from "@/lib/billing/access";
import { PLAN_IDS, PLANS, priceIdFor } from "@/lib/billing/plans";
import { getClinicBilling } from "@/lib/billing/service";
import { isStripeConfigured } from "@/lib/billing/stripe";

const day = (date: Date | null) => (date ? format(date, "d MMM yyyy") : "");

const statusText = (access: BillingAccess) => {
  switch (access.state) {
    case "trial":
      return {
        title: `Free trial: ${access.daysLeft} day${access.daysLeft === 1 ? "" : "s"} left`,
        body: `Everything in Pro until ${day(access.trialEndsAt)}. No card needed. Choose a plan any time; your remaining trial days carry over.`,
      };
    case "subscribed":
      if (access.cancelAtPeriodEnd) {
        return {
          title: `${access.plan.name} plan, ending`,
          body: `Your subscription ends on ${day(access.periodEnd)}. Renew it from Manage billing to keep access.`,
        };
      }
      return access.status === "TRIALING"
        ? {
            title: `${access.plan.name} plan (trial)`,
            body: `Your card is on file. The first charge is on ${day(access.periodEnd)}.`,
          }
        : {
            title: `${access.plan.name} plan`,
            body: `Renews on ${day(access.periodEnd)}.`,
          };
    case "past_due":
      return {
        title: "Payment failed",
        body: "Stripe couldn't charge your card and is retrying. Update your payment method to keep the dashboard and online booking running.",
      };
    case "inactive":
      return access.reason === "canceled"
        ? {
            title: "Subscription ended",
            body: "The dashboard and online booking are paused. Choose a plan to turn them back on. Your data is kept.",
          }
        : {
            title: "Your free trial has ended",
            body: "The dashboard and online booking are paused. Choose a plan to turn them back on. Your data is kept.",
          };
  }
};

export default async function BillingPage({
  searchParams,
}: PageProps<"/dashboard/billing">) {
  const member = await requireClinicMember({ allowInactive: true });
  const { checkout } = await searchParams;
  const access = member.billing;
  const canManage = can(member.role, "billing.manage");
  const { subscription } = await getClinicBilling(member.clinicId);
  const configured =
    isStripeConfigured() && PLAN_IDS.every((plan) => priceIdFor(plan));
  const hasPaidPlan =
    access.state === "subscribed" || access.state === "past_due";
  const status = statusText(access);
  const waitingForStripe = checkout === "success" && !hasPaidPlan;

  return (
    <>
      <PageHeader
        title="Billing"
        description="Your plan, payment method and invoices."
        actions={canManage && subscription ? <PortalButton /> : undefined}
      />

      {waitingForStripe && (
        <p role="status" className="bg-muted/40 rounded-lg border p-4 text-sm">
          Thanks! Stripe is confirming your subscription. This page updates on
          its own within a few seconds.
          <AwaitSubscription />
        </p>
      )}
      {checkout === "cancelled" && (
        <p role="status" className="rounded-lg border p-4 text-sm">
          Checkout was cancelled. Nothing was charged.
        </p>
      )}

      <Card
        className={
          access.state === "past_due" || !access.active
            ? "border-destructive"
            : undefined
        }
      >
        <CardHeader>
          <CardTitle>{status.title}</CardTitle>
          <CardDescription>{status.body}</CardDescription>
        </CardHeader>
        {!canManage && (
          <CardContent className="text-sm">
            Only the clinic owner can change the plan.
          </CardContent>
        )}
      </Card>

      {!configured && canManage && (
        <p className="text-muted-foreground rounded-lg border border-dashed p-4 text-sm">
          Billing isn&apos;t set up on this server yet. Set{" "}
          <code>STRIPE_SECRET_KEY</code>, <code>STRIPE_WEBHOOK_SECRET</code>,{" "}
          <code>STRIPE_PRICE_STARTER</code> and <code>STRIPE_PRICE_PRO</code>.
        </p>
      )}

      <section className="grid gap-4 sm:grid-cols-2">
        {PLAN_IDS.map((planId) => {
          const plan = PLANS[planId];
          const current = hasPaidPlan && access.plan.id === planId;
          return (
            <Card key={planId}>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  {plan.name}
                  {current && <Badge>Current plan</Badge>}
                </CardTitle>
                <CardDescription>{plan.description}</CardDescription>
              </CardHeader>
              <CardContent>
                <ul className="flex flex-col gap-1 text-sm">
                  {[
                    `${plan.maxDoctors} doctor${plan.maxDoctors === 1 ? "" : "s"}`,
                    `${plan.maxMembers} team members`,
                    "Online booking page and email confirmations",
                  ].map((feature) => (
                    <li key={feature} className="flex items-center gap-2">
                      <CheckIcon className="size-4" aria-hidden />
                      {feature}
                    </li>
                  ))}
                </ul>
              </CardContent>
              {canManage && configured && !hasPaidPlan && (
                <CardFooter>
                  <CheckoutButton
                    plan={planId}
                    label={`Choose ${plan.name}`}
                    primary={planId === "pro"}
                  />
                </CardFooter>
              )}
            </Card>
          );
        })}
      </section>
      {hasPaidPlan && canManage && (
        <p className="text-muted-foreground text-sm">
          To switch plans, update your card or cancel, use Manage billing.
          Prices and invoices are shown in Stripe.
        </p>
      )}
    </>
  );
}
