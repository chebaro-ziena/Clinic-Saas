import { z } from "zod";
import { localDateSchema } from "@/features/booking/schemas";
import { localWeekDates } from "@/lib/scheduling/calendar";
import {
  addLocalDays,
  localDateSpanToUtc,
  localToday,
  type LocalDate,
} from "@/lib/scheduling/slots";

export const CALENDAR_VIEWS = ["day", "week"] as const;
export type CalendarView = (typeof CALENDAR_VIEWS)[number];

export type CalendarState = {
  view: CalendarView;
  date: LocalDate;
  dates: LocalDate[];
  range: { from: Date; to: Date };
  previous: LocalDate;
  next: LocalDate;
  today: LocalDate;
};

/** Reads ?view and ?date (falling back to this week / today in the clinic timezone). */
export const resolveCalendar = (
  params: { view?: string; date?: string },
  timeZone: string,
  now = new Date(),
): CalendarState => {
  const today = localToday(now, timeZone);
  const view = z.enum(CALENDAR_VIEWS).catch("week").parse(params.view);
  const date = localDateSchema.catch(today).parse(params.date);
  const dates = view === "day" ? [date] : localWeekDates(date);
  const first = dates[0] ?? date;
  const last = dates[dates.length - 1] ?? date;
  const span = localDateSpanToUtc(first, last, timeZone);
  const step = view === "day" ? 1 : 7;
  return {
    view,
    date,
    dates,
    range: { from: span.startsAt, to: span.endsAt },
    previous: addLocalDays(date, -step),
    next: addLocalDays(date, step),
    today,
  };
};

export const calendarHref = (
  view: CalendarView,
  date: LocalDate,
  doctorId?: string,
) =>
  `/dashboard/appointments?view=${view}&date=${date}${doctorId ? `&doctor=${doctorId}` : ""}`;
