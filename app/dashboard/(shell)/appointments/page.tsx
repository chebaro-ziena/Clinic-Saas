import { ChevronLeftIcon, ChevronRightIcon, PlusIcon } from "lucide-react";
import Link from "next/link";
import { PageHeader } from "@/components/layout/page-header";
import { buttonVariants } from "@/components/ui/button";
import {
  DayAgenda,
  WeekGrid,
} from "@/features/appointments/components/calendar";
import { listAppointments } from "@/features/appointments/service";
import { listDoctors } from "@/features/doctors/service";
import { calendarHref, resolveCalendar } from "@/features/appointments/view";
import { requirePermission } from "@/lib/auth/guards";
import { can } from "@/lib/auth/permissions";
import { formatLocalDateLabel } from "@/lib/scheduling/timezone";
import { cn } from "@/lib/utils";

const single = (value: string | string[] | undefined) =>
  typeof value === "string" ? value : undefined;

export default async function AppointmentsPage({
  searchParams,
}: PageProps<"/dashboard/appointments">) {
  const member = await requirePermission("appointments.view");
  const query = await searchParams;
  const timeZone = member.clinic.timezone;
  const now = new Date();
  const calendar = resolveCalendar(
    { view: single(query.view), date: single(query.date) },
    timeZone,
    now,
  );
  const doctors = await listDoctors(member.clinicId);
  const doctorFilter = doctors.find(
    (doctor) => doctor.id === single(query.doctor),
  );
  const doctorId = doctorFilter?.id;
  const showDoctor = doctors.length > 1;
  const appointments = await listAppointments(member.clinicId, {
    ...calendar.range,
    doctorId,
  });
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
          can(member.role, "appointments.book") && (
            <Link
              href="/dashboard/appointments/new"
              className={buttonVariants()}
            >
              <PlusIcon /> New appointment
            </Link>
          )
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
            href={calendarHref(calendar.view, calendar.previous, doctorId)}
            aria-label={`Previous ${calendar.view}`}
            className={buttonVariants({ variant: "outline", size: "icon" })}
          >
            <ChevronLeftIcon className="rtl:rotate-180" />
          </Link>
          <Link
            href={calendarHref(calendar.view, calendar.today, doctorId)}
            className={buttonVariants({ variant: "outline" })}
          >
            Today
          </Link>
          <Link
            href={calendarHref(calendar.view, calendar.next, doctorId)}
            aria-label={`Next ${calendar.view}`}
            className={buttonVariants({ variant: "outline", size: "icon" })}
          >
            <ChevronRightIcon className="rtl:rotate-180" />
          </Link>
          <h2 className="ms-2 text-lg font-medium tabular-nums">{title}</h2>
        </div>
        <nav
          aria-label="Calendar view"
          className="flex rounded-md border p-0.5"
        >
          {(["day", "week"] as const).map((view) => (
            <Link
              key={view}
              href={calendarHref(view, calendar.date, doctorId)}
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
      {showDoctor && (
        <nav aria-label="Doctors" className="flex flex-wrap gap-1">
          {[{ id: undefined, name: "All doctors" }, ...doctors].map(
            (doctor) => {
              const active = doctor.id === doctorId;
              return (
                <Link
                  key={doctor.id ?? "all"}
                  href={calendarHref(calendar.view, calendar.date, doctor.id)}
                  aria-current={active ? "page" : undefined}
                  className={buttonVariants({
                    variant: active ? "secondary" : "ghost",
                    size: "sm",
                  })}
                >
                  {doctor.id === member.doctorId
                    ? `${doctor.name} (you)`
                    : doctor.name}
                </Link>
              );
            },
          )}
        </nav>
      )}
      {calendar.view === "day" ? (
        <DayAgenda
          appointments={appointments}
          timeZone={timeZone}
          now={now}
          actor={member}
          showDoctor={showDoctor && !doctorId}
        />
      ) : (
        <WeekGrid
          calendar={calendar}
          appointments={appointments}
          timeZone={timeZone}
          now={now}
          actor={member}
          doctorId={doctorId}
          showDoctor={showDoctor && !doctorId}
        />
      )}
    </>
  );
}
