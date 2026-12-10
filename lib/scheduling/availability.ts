import { minutesToTime } from "./time";

export const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6] as const;
export type Weekday = (typeof WEEKDAYS)[number];

export const WEEKDAY_LABELS: Record<Weekday, string> = {
  0: "Sunday",
  1: "Monday",
  2: "Tuesday",
  3: "Wednesday",
  4: "Thursday",
  5: "Friday",
  6: "Saturday",
};

/** Minutes since local midnight in the clinic timezone, end exclusive. */
export type TimeInterval = { startMinute: number; endMinute: number };
export type WeeklySchedule = Record<Weekday, TimeInterval[]>;
export type AvailabilityRuleInput = TimeInterval & { weekday: Weekday };

const MINUTES_PER_DAY = 24 * 60;

export const emptySchedule = (): WeeklySchedule => ({
  0: [],
  1: [],
  2: [],
  3: [],
  4: [],
  5: [],
  6: [],
});

/** Default for new clinics: Monday to Friday, 09:00 to 17:00. */
export const defaultSchedule = (): WeeklySchedule => {
  const schedule = emptySchedule();
  for (const weekday of [1, 2, 3, 4, 5] as const) {
    schedule[weekday] = [{ startMinute: 9 * 60, endMinute: 17 * 60 }];
  }
  return schedule;
};

const sortIntervals = (intervals: TimeInterval[]) =>
  [...intervals].sort((a, b) => a.startMinute - b.startMinute);

/** Returns a human-readable problem, or null when the schedule is valid. */
export const findScheduleProblem = (
  schedule: WeeklySchedule,
): string | null => {
  for (const weekday of WEEKDAYS) {
    const intervals = sortIntervals(schedule[weekday]);
    const label = WEEKDAY_LABELS[weekday];
    for (const [index, interval] of intervals.entries()) {
      const { startMinute, endMinute } = interval;
      if (
        !Number.isInteger(startMinute) ||
        !Number.isInteger(endMinute) ||
        startMinute < 0 ||
        endMinute > MINUTES_PER_DAY
      ) {
        return `${label}: times must be within the day.`;
      }
      if (endMinute <= startMinute) {
        return `${label}: ${minutesToTime(startMinute)} to ${minutesToTime(endMinute)} must end after it starts.`;
      }
      const previous = intervals[index - 1];
      if (previous && startMinute < previous.endMinute) {
        return `${label}: ${minutesToTime(previous.startMinute)} to ${minutesToTime(previous.endMinute)} overlaps ${minutesToTime(startMinute)} to ${minutesToTime(endMinute)}.`;
      }
    }
  }
  return null;
};

export const scheduleToRules = (
  schedule: WeeklySchedule,
): AvailabilityRuleInput[] =>
  WEEKDAYS.flatMap((weekday) =>
    sortIntervals(schedule[weekday]).map((interval) => ({
      weekday,
      ...interval,
    })),
  );

const isWeekday = (value: number): value is Weekday =>
  (WEEKDAYS as readonly number[]).includes(value);

export const rulesToSchedule = (
  rules: readonly { weekday: number; startMinute: number; endMinute: number }[],
): WeeklySchedule => {
  const schedule = emptySchedule();
  for (const { weekday, startMinute, endMinute } of rules) {
    if (isWeekday(weekday)) schedule[weekday].push({ startMinute, endMinute });
  }
  for (const weekday of WEEKDAYS)
    schedule[weekday] = sortIntervals(schedule[weekday]);
  return schedule;
};
