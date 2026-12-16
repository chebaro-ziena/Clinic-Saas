import { getMessages } from "@/lib/i18n/server";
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
import { DailyChart } from "@/features/analytics/components/daily-chart";
import {
  parseRange,
  rangeDates,
  RANGES,
  type Breakdown,
} from "@/features/analytics/metrics";
import { getClinicAnalytics } from "@/features/analytics/service";
import { formatPrice } from "@/features/services/schemas";
import { requirePermission } from "@/lib/auth/guards";
import { localToday } from "@/lib/scheduling/slots";

const percent = (value: number | null) =>
  value === null ? "–" : `${Math.round(value * 100)}%`;

const Stat = ({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint?: string;
}) => (
  <Card size="sm">
    <CardHeader>
      <CardDescription>{label}</CardDescription>
      <CardTitle className="text-2xl tabular-nums">{value}</CardTitle>
      {hint && <p className="text-muted-foreground text-xs">{hint}</p>}
    </CardHeader>
  </Card>
);

const BreakdownList = ({
  title,
  rows,
  names,
  labels,
}: {
  title: string;
  rows: Breakdown[];
  names: Record<string, string>;
  labels: { none: string; removed: string };
}) => (
  <Card>
    <CardHeader>
      <CardTitle>{title}</CardTitle>
    </CardHeader>
    <CardContent>
      {rows.length === 0 ? (
        <p className="text-muted-foreground text-sm">{labels.none}</p>
      ) : (
        <ul className="flex flex-col divide-y text-sm">
          {rows.map((row) => (
            <li key={row.id} className="flex justify-between gap-4 py-2">
              <span>{names[row.id] ?? labels.removed}</span>
              <span className="text-muted-foreground tabular-nums">
                {row.count} · {formatPrice(row.revenueCents)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </CardContent>
  </Card>
);

export default async function AnalyticsPage({
  searchParams,
}: PageProps<"/dashboard/analytics">) {
  const member = await requirePermission("analytics.view");
  const range = parseRange((await searchParams).range);
  const timeZone = member.clinic.timezone;
  const dates = rangeDates(localToday(new Date(), timeZone), range);
  const { locale, t } = await getMessages();
  const an = t.dash.analytics;
  const metrics = await getClinicAnalytics(member.clinicId, {
    dates,
    timeZone,
  });

  return (
    <>
      <PageHeader
        title={an.title}
        description={an.description(range, timeZone)}
        actions={
          <nav className="flex gap-1" aria-label={an.range}>
            {RANGES.map((days) => (
              <Link
                key={days}
                href={`/dashboard/analytics?range=${days}`}
                aria-current={days === range ? "page" : undefined}
                className={buttonVariants({
                  size: "sm",
                  variant: days === range ? "default" : "outline",
                })}
              >
                {an.days(days)}
              </Link>
            ))}
          </nav>
        }
      />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <Stat label={an.booked} value={String(metrics.booked)} />
        <Stat label={an.completed} value={String(metrics.byStatus.COMPLETED)} />
        <Stat
          label={an.noShowRate}
          value={percent(metrics.noShowRate)}
          hint={an.noShowHint}
        />
        <Stat
          label={an.cancellationRate}
          value={percent(metrics.cancellationRate)}
        />
        <Stat label={an.newPatients} value={String(metrics.newPatients)} />
      </div>
      <Card>
        <CardHeader>
          <CardTitle>{an.perDay}</CardTitle>
          <CardDescription>
            {an.perDayBody}{" "}
            <span className="tabular-nums">
              {formatPrice(metrics.revenueCents)}
            </span>{" "}
            {an.currentPrices}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <DailyChart daily={metrics.daily} locale={locale} />
        </CardContent>
      </Card>
      <div className="grid gap-6 md:grid-cols-2">
        <BreakdownList
          title={an.byService}
          rows={metrics.services}
          names={metrics.serviceNames}
          labels={an}
        />
        <BreakdownList
          title={an.byDoctor}
          rows={metrics.doctors}
          names={metrics.doctorNames}
          labels={an}
        />
      </div>
    </>
  );
}
