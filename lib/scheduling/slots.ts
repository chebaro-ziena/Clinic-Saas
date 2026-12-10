import { TZDate } from "@date-fns/tz";
import type { AvailabilityRuleInput } from "./availability";

/** A half-open UTC range [startsAt, endsAt). */
export type TimeRange = { startsAt: Date; endsAt: Date };

/** A calendar date in the clinic timezone, "yyyy-MM-dd". */
export type LocalDate = string;

export type SlotQuery = {
  timeZone: string;
  rules: readonly AvailabilityRuleInput[];
  /** Time off and existing active appointments. */
  blocked: readonly TimeRange[];
  durationMinutes: number;
  /** Distance between candidate starts. Defaults to the service duration. */
  stepMinutes?: number;
  /** First and last local dates to generate, inclusive. */
  fromDate: LocalDate;
  toDate: LocalDate;
  now: Date;
  /** Slots must start at least this long after `now`. */
  minNoticeMinutes?: number;
};

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;
const LOCAL_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

type CalendarDay = { year: number; month: number; day: number };

const parseLocalDate = (value: LocalDate): CalendarDay => {
  const match = LOCAL_DATE.exec(value);
  const [year, month, day] = (match?.slice(1) ?? []).map(Number);
  if (year === undefined || month === undefined || day === undefined) {
    throw new RangeError(`Invalid local date: ${value}`);
  }
  const check = new Date(Date.UTC(year, month - 1, day));
  if (check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) {
    throw new RangeError(`Invalid local date: ${value}`);
  }
  return { year, month, day };
};

/** Calendar arithmetic only (no timezone involved). */
const calendarDays = (from: LocalDate, to: LocalDate): CalendarDay[] => {
  const start = parseLocalDate(from);
  const end = parseLocalDate(to);
  const startMs = Date.UTC(start.year, start.month - 1, start.day);
  const endMs = Date.UTC(end.year, end.month - 1, end.day);
  const days: CalendarDay[] = [];
  for (let ms = startMs; ms <= endMs; ms += DAY_MS) {
    const date = new Date(ms);
    days.push({
      year: date.getUTCFullYear(),
      month: date.getUTCMonth() + 1,
      day: date.getUTCDate(),
    });
  }
  return days;
};

const weekdayOf = ({ year, month, day }: CalendarDay) =>
  new Date(Date.UTC(year, month - 1, day)).getUTCDay();

/** Wall-clock minute of a local day in `timeZone` to a UTC instant. */
const localMinuteToUtc = (
  { year, month, day }: CalendarDay,
  minute: number,
  timeZone: string,
): Date =>
  new Date(
    new TZDate(
      year,
      month - 1,
      day,
      Math.floor(minute / 60),
      minute % 60,
      timeZone,
    ).getTime(),
  );

const overlaps = (start: number, end: number, range: TimeRange) =>
  start < range.endsAt.getTime() && range.startsAt.getTime() < end;

/**
 * Bookable start times (UTC) for one doctor and one service duration.
 *
 * Weekly rules are wall-clock minutes in the clinic timezone, so a 09:00 rule
 * stays at 09:00 local across DST changes. Candidates step forward in real
 * time from each interval's start, and a slot must end within the interval,
 * so intervals shortened or lengthened by DST get fewer or more slots.
 */
export const generateSlots = ({
  timeZone,
  rules,
  blocked,
  durationMinutes,
  stepMinutes = durationMinutes,
  fromDate,
  toDate,
  now,
  minNoticeMinutes = 0,
}: SlotQuery): Date[] => {
  if (durationMinutes <= 0 || stepMinutes <= 0) {
    throw new RangeError("Duration and step must be positive.");
  }
  const durationMs = durationMinutes * MINUTE_MS;
  const stepMs = stepMinutes * MINUTE_MS;
  const earliest = now.getTime() + minNoticeMinutes * MINUTE_MS;
  const slots = new Set<number>();

  for (const day of calendarDays(fromDate, toDate)) {
    const weekday = weekdayOf(day);
    for (const rule of rules) {
      if (rule.weekday !== weekday) continue;
      const intervalStart = localMinuteToUtc(day, rule.startMinute, timeZone);
      const intervalEnd = localMinuteToUtc(day, rule.endMinute, timeZone);
      for (
        let start = intervalStart.getTime();
        start + durationMs <= intervalEnd.getTime();
        start += stepMs
      ) {
        const end = start + durationMs;
        if (start < earliest) continue;
        if (blocked.some((range) => overlaps(start, end, range))) continue;
        slots.add(start);
      }
    }
  }

  return [...slots].sort((a, b) => a - b).map((ms) => new Date(ms));
};

/** Today's date in `timeZone`, "yyyy-MM-dd". */
export const localToday = (now: Date, timeZone: string): LocalDate => {
  const zoned = new TZDate(now.getTime(), timeZone);
  return [
    zoned.getFullYear(),
    String(zoned.getMonth() + 1).padStart(2, "0"),
    String(zoned.getDate()).padStart(2, "0"),
  ].join("-");
};

/** Adds whole calendar days to a local date. */
export const addLocalDays = (date: LocalDate, days: number): LocalDate => {
  const { year, month, day } = parseLocalDate(date);
  return new Date(Date.UTC(year, month - 1, day + days))
    .toISOString()
    .slice(0, 10);
};

export const isLocalDate = (value: string): value is LocalDate => {
  try {
    parseLocalDate(value);
    return true;
  } catch {
    return false;
  }
};

/** UTC range covering a local date span, for loading blocked times from the DB. */
export const localDateSpanToUtc = (
  fromDate: LocalDate,
  toDate: LocalDate,
  timeZone: string,
): TimeRange => ({
  startsAt: localMinuteToUtc(parseLocalDate(fromDate), 0, timeZone),
  endsAt: localMinuteToUtc(
    parseLocalDate(addLocalDays(toDate, 1)),
    0,
    timeZone,
  ),
});
