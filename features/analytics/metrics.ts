import type { AppointmentStatus } from "@/lib/generated/prisma/enums";
import { toLocalDate } from "@/lib/scheduling/calendar";
import { addLocalDays, type LocalDate } from "@/lib/scheduling/slots";

export const RANGES = [7, 30, 90] as const;
export type RangeDays = (typeof RANGES)[number];
export const DEFAULT_RANGE: RangeDays = 30;

export const parseRange = (value: string | string[] | undefined): RangeDays =>
  RANGES.find((days) => String(days) === value) ?? DEFAULT_RANGE;

/** Local dates of the range, oldest first, ending today. */
export const rangeDates = (today: LocalDate, days: RangeDays): LocalDate[] =>
  Array.from({ length: days }, (_, index) =>
    addLocalDays(today, index - days + 1),
  );

export type AnalyticsAppointment = {
  status: AppointmentStatus;
  startsAt: Date;
  serviceId: string;
  doctorId: string;
  patientId: string;
};

export type Breakdown = { id: string; count: number; revenueCents: number };

export type ClinicMetrics = {
  /** All appointments in the range, cancelled ones included. */
  booked: number;
  byStatus: Record<AppointmentStatus, number>;
  /** No-shows out of appointments with a recorded outcome; null without outcomes. */
  noShowRate: number | null;
  /** Cancelled out of all booked; null when nothing was booked. */
  cancellationRate: number | null;
  /** Completed appointments at each service's current price. */
  revenueCents: number;
  /** Patients whose first appointment ever falls in the range. */
  newPatients: number;
  /** Non-cancelled appointments per local day, for every day of the range. */
  daily: { date: LocalDate; count: number }[];
  /** Non-cancelled appointments per service and doctor, most first. */
  services: Breakdown[];
  doctors: Breakdown[];
};

type MetricsInput = {
  appointments: readonly AnalyticsAppointment[];
  /** Each patient's first appointment start, across all time. */
  firstVisits: ReadonlyMap<string, Date>;
  priceCents: ReadonlyMap<string, number>;
  dates: readonly LocalDate[];
  timeZone: string;
};

const emptyStatusCounts = (): Record<AppointmentStatus, number> => ({
  PENDING: 0,
  CONFIRMED: 0,
  COMPLETED: 0,
  NO_SHOW: 0,
  CANCELLED: 0,
});

const ratio = (part: number, whole: number) =>
  whole === 0 ? null : part / whole;

const breakdown = (
  rows: readonly AnalyticsAppointment[],
  keyOf: (row: AnalyticsAppointment) => string,
  revenueOf: (row: AnalyticsAppointment) => number,
): Breakdown[] => {
  const totals = new Map<string, Breakdown>();
  for (const row of rows) {
    const key = keyOf(row);
    const entry = totals.get(key) ?? { id: key, count: 0, revenueCents: 0 };
    entry.count += 1;
    entry.revenueCents += revenueOf(row);
    totals.set(key, entry);
  }
  return [...totals.values()].sort(
    (a, b) => b.count - a.count || a.id.localeCompare(b.id),
  );
};

export const summarizeAppointments = ({
  appointments,
  firstVisits,
  priceCents,
  dates,
  timeZone,
}: MetricsInput): ClinicMetrics => {
  const byStatus = emptyStatusCounts();
  for (const { status } of appointments) byStatus[status] += 1;

  const held = appointments.filter(({ status }) => status !== "CANCELLED");
  const revenueOf = (row: AnalyticsAppointment) =>
    row.status === "COMPLETED" ? (priceCents.get(row.serviceId) ?? 0) : 0;

  const perDay = new Map<LocalDate, number>(dates.map((date) => [date, 0]));
  for (const row of held) {
    const date = toLocalDate(row.startsAt, timeZone);
    const count = perDay.get(date);
    if (count !== undefined) perDay.set(date, count + 1);
  }

  const inRange = new Set(dates);
  const patients = new Set(appointments.map(({ patientId }) => patientId));
  const newPatients = [...patients].filter((patientId) => {
    const first = firstVisits.get(patientId);
    return first !== undefined && inRange.has(toLocalDate(first, timeZone));
  }).length;

  return {
    booked: appointments.length,
    byStatus,
    noShowRate: ratio(byStatus.NO_SHOW, byStatus.NO_SHOW + byStatus.COMPLETED),
    cancellationRate: ratio(byStatus.CANCELLED, appointments.length),
    revenueCents: held.reduce((sum, row) => sum + revenueOf(row), 0),
    newPatients,
    daily: dates.map((date) => ({ date, count: perDay.get(date) ?? 0 })),
    services: breakdown(held, (row) => row.serviceId, revenueOf),
    doctors: breakdown(held, (row) => row.doctorId, revenueOf),
  };
};
