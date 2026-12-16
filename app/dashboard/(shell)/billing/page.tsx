import type { Messages } from "@/lib/i18n/messages/en";
import { getMessages } from "@/lib/i18n/server";
import { formatDateInZone } from "@/lib/scheduling/timezone";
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

const statusText = (
  access: BillingAccess,
  t: Messages["dash"]["billing"],
  day: (date: Date | null) => string,
) => {
  switch (access.state) {
    case "trial":
      return {
        title: t.trialTitle(access.daysLeft),
        body: t.trialBody(day(access.trialEndsAt)),
      };
    case "subscribed":
      if (access.cancelAtPeriodEnd) {
        return {
          title: t.endingTitle(access.plan.name),
          body: t.endingBody(day(access.periodEnd)),
        };
      }
      return access.status === "TRIALING"
        ? {
            title: t.trialingTitle(access.plan.name),
            body: t.trialingBody(day(access.periodEnd)),
          }
        : {
            title: t.activeTitle(access.plan.name),
            body: t.activeBody(day(access.periodEnd)),
          };
    case "past_due":
      return { title: t.pastDueTitle, body: t.pastDueBody };
    case "inactive":
      return {
        title: access.reason === "canceled" ? t.endedTitle : t.trialEndedTitle,
        body: t.pausedBody,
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
  const { locale, t } = await getMessages();
  const b = t.dash.billing;
  const day = (date: Date | null) =>
    date ? formatDateInZone(date, member.clinic.timezone, locale) : "";
  const status = statusText(access, b, day);
  const waitingForStripe = checkout === "success" && !hasPaidPlan;

  return (
    <>
      <PageHeader
        title={b.title}
        description={b.description}
        actions={canManage && subscription ? <PortalButton /> : undefined}
      />

      {waitingForStripe && (
        <p role="status" className="bg-muted/40 rounded-lg border p-4 text-sm">
          {b.confirming}
          <AwaitSubscription />
        </p>
      )}
      {checkout === "cancelled" && (
        <p role="status" className="rounded-lg border p-4 text-sm">
          {b.checkoutCancelled}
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
          <CardContent className="text-sm">{b.ownerOnly}</CardContent>
        )}
      </Card>

      {!configured && canManage && (
        <p className="text-muted-foreground rounded-lg border border-dashed p-4 text-sm">
          {b.notConfigured} <code>STRIPE_SECRET_KEY</code>,{" "}
          <code>STRIPE_WEBHOOK_SECRET</code>, <code>STRIPE_PRICE_STARTER</code>{" "}
          and <code>STRIPE_PRICE_PRO</code>.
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
                  {current && <Badge>{b.current}</Badge>}
                </CardTitle>
                <CardDescription>{b.planDescriptions[planId]}</CardDescription>
              </CardHeader>
              <CardContent>
                <ul className="flex flex-col gap-1 text-sm">
                  {[
                    b.doctorsIncluded(plan.maxDoctors),
                    b.membersIncluded(plan.maxMembers),
                    b.bookingFeature,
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
                    label={b.choose(plan.name)}
                    primary={planId === "pro"}
                  />
                </CardFooter>
              )}
            </Card>
          );
        })}
      </section>
      {hasPaidPlan && canManage && (
        <p className="text-muted-foreground text-sm">{b.manageHint}</p>
      )}
    </>
  );
}
