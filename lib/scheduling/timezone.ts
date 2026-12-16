import { TZDate } from "@date-fns/tz";
import { format, type Locale as DateFnsLocale } from "date-fns";
import { ar } from "date-fns/locale/ar";
import { enUS } from "date-fns/locale/en-US";

/** UI language for month and weekday names. Times stay 24-hour in every language. */
export type DisplayLocale = "en" | "ar";

const DATE_LOCALES: Record<DisplayLocale, DateFnsLocale> = { en: enUS, ar };

const withLocale = (locale: DisplayLocale) => ({
  locale: DATE_LOCALES[locale],
});

const LOCAL_DATETIME = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

export const isValidTimeZone = (timeZone: string): boolean => {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone });
    return true;
  } catch {
    return false;
  }
};

export const listTimeZones = (): string[] => Intl.supportedValuesOf("timeZone");

/** "2027-03-01T09:30" as wall-clock time in `timeZone` to a UTC Date. */
export const zonedLocalToUtc = (local: string, timeZone: string): Date => {
  const match = LOCAL_DATETIME.exec(local);
  if (!match) throw new RangeError(`Invalid local date-time: ${local}`);
  const [year, month, day, hour, minute] = match.slice(1).map(Number);
  if (
    year === undefined ||
    month === undefined ||
    day === undefined ||
    hour === undefined ||
    minute === undefined
  ) {
    throw new RangeError(`Invalid local date-time: ${local}`);
  }
  return new Date(
    new TZDate(year, month - 1, day, hour, minute, timeZone).getTime(),
  );
};

/** UTC Date to "yyyy-MM-ddTHH:mm" wall-clock time in `timeZone`. */
export const utcToZonedLocal = (date: Date, timeZone: string): string =>
  format(new TZDate(date, timeZone), "yyyy-MM-dd'T'HH:mm");

/** Human-readable date-time in the clinic timezone, e.g. "Mon, Mar 1, 2027 09:30". */
export const formatInTimeZone = (
  date: Date,
  timeZone: string,
  locale: DisplayLocale = "en",
): string =>
  format(
    new TZDate(date, timeZone),
    "EEE, MMM d, yyyy HH:mm",
    withLocale(locale),
  );

/** Calendar date in `timeZone`, e.g. "Mar 1, 2027". */
export const formatDateInZone = (
  date: Date,
  timeZone: string,
  locale: DisplayLocale = "en",
): string =>
  format(new TZDate(date, timeZone), "MMM d, yyyy", withLocale(locale));

/** Wall-clock time in `timeZone`, "HH:mm". */
export const formatTimeInZone = (date: Date, timeZone: string): string =>
  format(new TZDate(date, timeZone), "HH:mm");

/** "yyyy-MM-dd" to a short label such as "Mon 1 Mar" (calendar date, no timezone). */
export const formatLocalDateLabel = (
  date: string,
  locale: DisplayLocale = "en",
): string => {
  const [year, month, day] = date.split("-").map(Number);
  if (!year || !month || !day) throw new RangeError(`Invalid date: ${date}`);
  return format(
    new TZDate(year, month - 1, day, "UTC"),
    "EEE d MMM",
    withLocale(locale),
  );
};
