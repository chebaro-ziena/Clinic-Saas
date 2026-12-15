import { addLocalDays, localToday, type LocalDate } from "./slots";
import { utcToZonedLocal } from "./timezone";

/** Weekday of a calendar date, 0 = Sunday ... 6 = Saturday. */
const weekdayOf = (date: LocalDate): number => {
  const [year, month, day] = date.split("-").map(Number);
  if (!year || !month || !day) throw new RangeError(`Invalid date: ${date}`);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
};

/** Monday of the week containing `date` (weeks run Monday to Sunday). */
export const startOfLocalWeek = (date: LocalDate): LocalDate =>
  addLocalDays(date, -((weekdayOf(date) + 6) % 7));

/** The 7 calendar dates of the week containing `date`, Monday first. */
export const localWeekDates = (date: LocalDate): LocalDate[] => {
  const monday = startOfLocalWeek(date);
  return Array.from({ length: 7 }, (_, index) => addLocalDays(monday, index));
};

/** Calendar date of a UTC instant in `timeZone`. */
export const toLocalDate = (instant: Date, timeZone: string): LocalDate =>
  utcToZonedLocal(instant, timeZone).slice(0, 10);

/**
 * Groups items by their local start date. Every date in `dates` gets an entry
 * (possibly empty); items keep their input order.
 */
export const groupByLocalDate = <T extends { startsAt: Date }>(
  items: readonly T[],
  dates: readonly LocalDate[],
  timeZone: string,
): Map<LocalDate, T[]> => {
  const groups = new Map<LocalDate, T[]>(dates.map((date) => [date, []]));
  for (const item of items) {
    groups.get(toLocalDate(item.startsAt, timeZone))?.push(item);
  }
  return groups;
};

export const isToday = (date: LocalDate, timeZone: string, now = new Date()) =>
  date === localToday(now, timeZone);
