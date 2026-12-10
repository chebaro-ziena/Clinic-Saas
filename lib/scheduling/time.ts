const MINUTES_PER_DAY = 24 * 60;

/** Converts minutes since local midnight (0 to 1440) to "HH:mm". */
export const minutesToTime = (minutes: number): string => {
  if (!Number.isInteger(minutes) || minutes < 0 || minutes > MINUTES_PER_DAY) {
    throw new RangeError(`Invalid minutes: ${minutes}`);
  }
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return `${String(hours).padStart(2, "0")}:${String(rest).padStart(2, "0")}`;
};

/** Parses "HH:mm" into minutes since local midnight. */
export const timeToMinutes = (time: string): number => {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time);
  if (!match?.[1] || !match[2]) throw new RangeError(`Invalid time: ${time}`);
  return Number(match[1]) * 60 + Number(match[2]);
};
