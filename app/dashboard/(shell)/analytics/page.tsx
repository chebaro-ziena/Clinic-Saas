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
}: {
  title: string;
  rows: Breakdown[];
  names: Record<string, string>;
}) => (
  <Card>
    <CardHeader>
      <CardTitle>{title}</CardTitle>
    </CardHeader>
    <CardContent>
      {rows.length === 0 ? (
        <p className="text-muted-foreground text-sm">No appointments yet.</p>
      ) : (
        <ul className="flex flex-col divide-y text-sm">
          {rows.map((row) => (
            <li key={row.id} className="flex justify-between gap-4 py-2">
              <span>{names[row.id] ?? "Removed"}</span>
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
  const metrics = await getClinicAnalytics(member.clinicId, {
    dates,
    timeZone,
  });

  return (
    <>
      <PageHeader
        title="Analytics"
        description={`Last ${range} days, by your clinic's local time (${timeZone}).`}
        actions={
          <nav className="flex gap-1" aria-label="Range">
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
                {days} days
              </Link>
            ))}
          </nav>
        }
      />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <Stat label="Booked" value={String(metrics.booked)} />
        <Stat label="Completed" value={String(metrics.byStatus.COMPLETED)} />
        <Stat
          label="No-show rate"
          value={percent(metrics.noShowRate)}
          hint="Of appointments with an outcome"
        />
        <Stat
          label="Cancellation rate"
          value={percent(metrics.cancellationRate)}
        />
        <Stat label="New patients" value={String(metrics.newPatients)} />
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Appointments per day</CardTitle>
          <CardDescription>
            Cancelled appointments are left out. Revenue from completed visits:{" "}
            <span className="tabular-nums">
              {formatPrice(metrics.revenueCents)}
            </span>{" "}
            (current prices).
          </CardDescription>
        </CardHeader>
        <CardContent>
          <DailyChart daily={metrics.daily} />
        </CardContent>
      </Card>
      <div className="grid gap-6 md:grid-cols-2">
        <BreakdownList
          title="By service"
          rows={metrics.services}
          names={metrics.serviceNames}
        />
        <BreakdownList
          title="By doctor"
          rows={metrics.doctors}
          names={metrics.doctorNames}
        />
      </div>
    </>
  );
}
