import { getMessages } from "@/lib/i18n/server";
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
  const { locale, t } = await getMessages();
  const o = t.dash.overview;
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
    { done: true, label: o.stepClinic, href: "/dashboard/settings" },
    {
      done: progress.services > 0,
      label: o.stepService,
      href: "/dashboard/services",
    },
    {
      done: progress.rules > 0,
      label: o.stepHours,
      href: "/dashboard/availability",
    },
  ];

  return (
    <>
      <PageHeader
        title={member.clinic.name}
        description={o.timezone(member.clinic.timezone)}
      />
      <div className="grid gap-6 md:grid-cols-2">
        <Card className="md:col-span-2">
          <CardHeader>
            <CardTitle>{o.comingUp}</CardTitle>
            <CardDescription>
              {agenda.todayCount === 0
                ? o.noMoreToday
                : o.todayCount(agenda.todayCount)}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {agenda.upcoming.length === 0 ? (
              <p className="text-muted-foreground text-sm">{o.nothingBooked}</p>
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
                        {formatInTimeZone(item.startsAt, timeZone, locale)}
                      </span>
                      <span className="text-muted-foreground">
                        {item.patient.name} · {item.service.name}
                      </span>
                    </Link>
                    <StatusBadge status={item.status} locale={locale} />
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
              {o.openCalendar}
            </Link>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>{o.getReady}</CardTitle>
            <CardDescription>{o.getReadyBody}</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="flex flex-col gap-3">
              {steps.map((step) => (
                <li key={step.label} className="flex items-center gap-3">
                  {step.done ? (
                    <CheckCircle2Icon
                      className="size-5 text-emerald-600"
                      aria-label={o.done}
                    />
                  ) : (
                    <CircleIcon
                      className="text-muted-foreground size-5"
                      aria-label={o.todo}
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
            <CardTitle>{o.bookingPage}</CardTitle>
            <CardDescription>{o.bookingPageBody}</CardDescription>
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
                {o.openBookingPage}
              </Link>
              <Link
                href="/dashboard/settings"
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                {o.editDetails}
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
