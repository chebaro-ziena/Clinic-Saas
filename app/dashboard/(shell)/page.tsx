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
import { StatusBadge } from "@/features/appointments/components/status-badge";
import { getAgendaSummary } from "@/features/appointments/service";
import { calendarHref } from "@/features/appointments/view";
import { getSetupProgress } from "@/features/clinic/service";
import { appUrl } from "@/lib/app-url";
import { requireClinicMember } from "@/lib/auth/guards";
import { toLocalDate } from "@/lib/scheduling/calendar";
import { localDateSpanToUtc, localToday } from "@/lib/scheduling/slots";
import { formatInTimeZone } from "@/lib/scheduling/timezone";

export default async function DashboardOverviewPage() {
  const member = await requireClinicMember();
  const progress = await getSetupProgress(member.clinicId);
  const bookingUrl = `${appUrl()}/c/${member.clinic.slug}`;
  const timeZone = member.clinic.timezone;
  const now = new Date();
  const today = localToday(now, timeZone);
  const todaySpan = localDateSpanToUtc(today, today, timeZone);
  const agenda = await getAgendaSummary(member.clinicId, {
    from: todaySpan.startsAt,
    to: todaySpan.endsAt,
    now,
  });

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
        <Card className="md:col-span-2">
          <CardHeader>
            <CardTitle>Coming up</CardTitle>
            <CardDescription>
              {agenda.todayCount === 0
                ? "No more appointments today."
                : `${agenda.todayCount} appointment${agenda.todayCount === 1 ? "" : "s"} today.`}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {agenda.upcoming.length === 0 ? (
              <p className="text-muted-foreground text-sm">
                Nothing booked yet. Share your booking page to get started.
              </p>
            ) : (
              <ul className="flex flex-col divide-y">
                {agenda.upcoming.map((item) => (
                  <li
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"
                  >
                    <Link
                      href={calendarHref(
                        "day",
                        toLocalDate(item.startsAt, timeZone),
                      )}
                      className="flex flex-col hover:underline"
                    >
                      <span className="font-medium tabular-nums">
                        {formatInTimeZone(item.startsAt, timeZone)}
                      </span>
                      <span className="text-muted-foreground">
                        {item.patient.name} · {item.service.name}
                      </span>
                    </Link>
                    <StatusBadge status={item.status} />
                  </li>
                ))}
              </ul>
            )}
            <Link
              href="/dashboard/appointments"
              className={buttonVariants({
                variant: "outline",
                size: "sm",
                className: "self-start",
              })}
            >
              Open calendar
            </Link>
          </CardContent>
        </Card>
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
              Share this link with patients so they can book online.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <code className="bg-muted rounded-md px-3 py-2 text-sm break-all">
              {bookingUrl}
            </code>
            <div className="flex flex-wrap gap-2">
              <Link
                href={`/c/${member.clinic.slug}`}
                target="_blank"
                className={buttonVariants({ size: "sm" })}
              >
                Open booking page
              </Link>
              <Link
                href="/dashboard/settings"
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                Edit clinic details
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
