import type { Locale } from "@/lib/i18n/config";
import { messagesFor } from "@/lib/i18n/translate";
import Link from "next/link";
import { groupByLocalDate } from "@/lib/scheduling/calendar";
import {
  formatLocalDateLabel,
  formatTimeInZone,
} from "@/lib/scheduling/timezone";
import { cn } from "@/lib/utils";
import type { AppointmentListItem } from "../service";
import { canManageAppointment, type Actor } from "@/lib/auth/permissions";
import { nextStatuses } from "../status";
import { calendarHref, type CalendarState } from "../view";
import { StatusActions } from "./status-actions";
import { StatusBadge } from "./status-badge";

type CalendarProps = {
  actor: Actor;
  /** Doctor filter to keep in links. */
  doctorId?: string;
  /** Show doctor names (clinics with several doctors). */
  showDoctor: boolean;
  calendar: CalendarState;
  appointments: AppointmentListItem[];
  timeZone: string;
  now: Date;
  locale: Locale;
};

const timeRange = (item: AppointmentListItem, timeZone: string) =>
  `${formatTimeInZone(item.startsAt, timeZone)} – ${formatTimeInZone(item.endsAt, timeZone)}`;

/** Detailed list for one day, with status actions. */
export const DayAgenda = ({
  appointments,
  timeZone,
  now,
  actor,
  showDoctor,
  locale,
}: Omit<CalendarProps, "calendar" | "doctorId">) => {
  const t = messagesFor(locale).dash.appointments;
  if (appointments.length === 0) {
    return (
      <p className="text-muted-foreground rounded-lg border border-dashed p-10 text-center text-sm">
        {t.noneToday}
      </p>
    );
  }
  return (
    <ol
      aria-label={t.list}
      className="flex flex-col divide-y rounded-lg border"
    >
      {appointments.map((item) => (
        <li
          key={item.id}
          className={cn(
            "flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between",
            item.status === "CANCELLED" && "opacity-60",
          )}
        >
          <div className="flex gap-4">
            <span className="w-28 shrink-0 text-sm font-medium tabular-nums">
              {timeRange(item, timeZone)}
            </span>
            <div className="flex min-w-0 flex-col gap-1 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href={`/dashboard/patients/${item.patient.id}`}
                  className="font-medium hover:underline"
                >
                  {item.patient.name}
                </Link>
                <StatusBadge status={item.status} locale={locale} />
              </div>
              <span className="text-muted-foreground">
                {item.service.name}
                {showDoctor && ` · ${item.doctor.name}`}
                {item.patient.phone && ` · ${item.patient.phone}`}
              </span>
              {item.notes && (
                <p className="text-muted-foreground line-clamp-3 text-pretty">
                  “{item.notes}”
                </p>
              )}
            </div>
          </div>
          <StatusActions
            appointmentId={item.id}
            current={item.status}
            patientName={item.patient.name}
            options={
              canManageAppointment(actor, item.doctor.id)
                ? nextStatuses(item.status, item.startsAt, now)
                : []
            }
          />
        </li>
      ))}
    </ol>
  );
};

/** Seven day columns; each appointment links to its day. */
export const WeekGrid = ({
  calendar,
  appointments,
  timeZone,
  doctorId,
  showDoctor,
  locale,
}: CalendarProps) => {
  const byDate = groupByLocalDate(appointments, calendar.dates, timeZone);
  return (
    <div className="grid gap-3 md:grid-cols-7">
      {calendar.dates.map((date) => {
        const items = byDate.get(date) ?? [];
        const isToday = date === calendar.today;
        return (
          <section
            key={date}
            aria-label={formatLocalDateLabel(date, locale)}
            className={cn(
              "flex min-h-32 flex-col gap-2 rounded-lg border p-2",
              isToday && "border-primary",
            )}
          >
            <Link
              href={calendarHref("day", date, doctorId)}
              className="flex items-baseline justify-between text-sm font-medium hover:underline"
            >
              {formatLocalDateLabel(date, locale)}
              {items.length > 0 && (
                <span className="text-muted-foreground text-xs tabular-nums">
                  {items.filter((item) => item.status !== "CANCELLED").length}
                </span>
              )}
            </Link>
            <ul className="flex flex-col gap-1.5">
              {items.map((item) => (
                <li key={item.id}>
                  <Link
                    href={calendarHref("day", date, doctorId)}
                    className={cn(
                      "hover:bg-muted flex flex-col rounded-md border px-2 py-1 text-xs",
                      item.status === "CANCELLED" &&
                        "text-muted-foreground line-through",
                      item.status === "NO_SHOW" && "border-destructive/40",
                    )}
                  >
                    <span className="font-medium tabular-nums">
                      {formatTimeInZone(item.startsAt, timeZone)}
                    </span>
                    <span className="truncate">{item.patient.name}</span>
                    <span className="text-muted-foreground truncate">
                      {showDoctor ? item.doctor.name : item.service.name}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
};
