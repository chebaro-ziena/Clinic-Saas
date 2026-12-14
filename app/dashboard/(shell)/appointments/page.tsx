import { ChevronLeftIcon, ChevronRightIcon, PlusIcon } from "lucide-react";
import Link from "next/link";
import { PageHeader } from "@/components/layout/page-header";
import { buttonVariants } from "@/components/ui/button";
import {
  DayAgenda,
  WeekGrid,
} from "@/features/appointments/components/calendar";
import { listAppointments } from "@/features/appointments/service";
import { calendarHref, resolveCalendar } from "@/features/appointments/view";
import { requireClinicMember } from "@/lib/auth/guards";
import { formatLocalDateLabel } from "@/lib/scheduling/timezone";
import { cn } from "@/lib/utils";

const single = (value: string | string[] | undefined) =>
  typeof value === "string" ? value : undefined;

export default async function AppointmentsPage({
  searchParams,
}: PageProps<"/dashboard/appointments">) {
  const member = await requireClinicMember();
  const query = await searchParams;
  const timeZone = member.clinic.timezone;
  const now = new Date();
  const calendar = resolveCalendar(
    { view: single(query.view), date: single(query.date) },
    timeZone,
    now,
  );
  const appointments = await listAppointments(member.clinicId, calendar.range);
  const first = calendar.dates[0] ?? calendar.date;
  const last = calendar.dates[calendar.dates.length - 1] ?? calendar.date;
  const title =
    calendar.view === "day"
      ? formatLocalDateLabel(calendar.date)
      : `${formatLocalDateLabel(first)} – ${formatLocalDateLabel(last)}`;

  return (
    <>
      <PageHeader
        title="Appointments"
        description={`Times in ${timeZone}.`}
        actions={
          <Link href="/dashboard/appointments/new" className={buttonVariants()}>
            <PlusIcon /> New appointment
          </Link>
        }
      />
      {single(query.booked) && (
        <p
          role="status"
          className="rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"
        >
          Appointment booked. The patient was emailed a confirmation.
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1">
          <Link
            href={calendarHref(calendar.view, calendar.previous)}
            aria-label={`Previous ${calendar.view}`}
            className={buttonVariants({ variant: "outline", size: "icon" })}
          >
            <ChevronLeftIcon />
          </Link>
          <Link
            href={calendarHref(calendar.view, calendar.today)}
            className={buttonVariants({ variant: "outline" })}
          >
            Today
          </Link>
          <Link
            href={calendarHref(calendar.view, calendar.next)}
            aria-label={`Next ${calendar.view}`}
            className={buttonVariants({ variant: "outline", size: "icon" })}
          >
            <ChevronRightIcon />
          </Link>
          <h2 className="ml-2 text-lg font-medium tabular-nums">{title}</h2>
        </div>
        <nav
          aria-label="Calendar view"
          className="flex rounded-md border p-0.5"
        >
          {(["day", "week"] as const).map((view) => (
            <Link
              key={view}
              href={calendarHref(view, calendar.date)}
              aria-current={view === calendar.view ? "page" : undefined}
              className={cn(
                "text-muted-foreground rounded px-3 py-1 text-sm capitalize",
                view === calendar.view && "bg-muted text-foreground",
              )}
            >
              {view}
            </Link>
          ))}
        </nav>
      </div>
      {calendar.view === "day" ? (
        <DayAgenda appointments={appointments} timeZone={timeZone} now={now} />
      ) : (
        <WeekGrid
          calendar={calendar}
          appointments={appointments}
          timeZone={timeZone}
          now={now}
        />
      )}
    </>
  );
}
