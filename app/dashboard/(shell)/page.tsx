import { CheckCircle2Icon, CircleIcon } from "lucide-react";
import Link from "next/link";
import { PageHeader } from "@/components/layout/page-header";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getSetupProgress } from "@/features/clinic/service";
import { appUrl } from "@/lib/app-url";
import { requireClinicMember } from "@/lib/auth/guards";

export default async function DashboardOverviewPage() {
  const member = await requireClinicMember();
  const progress = await getSetupProgress(member.clinicId);
  const bookingUrl = `${appUrl()}/c/${member.clinic.slug}`;

  const steps = [
    { done: true, label: "Create your clinic", href: "/dashboard/settings" },
    {
      done: progress.services > 0,
      label: "Add a bookable service",
      href: "/dashboard/services",
    },
    {
      done: progress.rules > 0,
      label: "Set your working hours",
      href: "/dashboard/availability",
    },
  ];

  return (
    <>
      <PageHeader
        title={member.clinic.name}
        description={`Timezone: ${member.clinic.timezone}`}
      />
      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Get ready for bookings</CardTitle>
            <CardDescription>
              Finish these steps so patients can book.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="flex flex-col gap-3">
              {steps.map((step) => (
                <li key={step.label} className="flex items-center gap-3">
                  {step.done ? (
                    <CheckCircle2Icon
                      className="size-5 text-emerald-600"
                      aria-label="Done"
                    />
                  ) : (
                    <CircleIcon
                      className="text-muted-foreground size-5"
                      aria-label="To do"
                    />
                  )}
                  <Link href={step.href} className="text-sm hover:underline">
                    {step.label}
                  </Link>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Your booking page</CardTitle>
            <CardDescription>
              Share this link with patients. Online booking opens in the next
              release.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <code className="bg-muted rounded-md px-3 py-2 text-sm break-all">
              {bookingUrl}
            </code>
            <Link
              href="/dashboard/settings"
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              Edit clinic details
            </Link>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
