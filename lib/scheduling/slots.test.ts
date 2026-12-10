import { describe, expect, it } from "vitest";
import {
  addLocalDays,
  generateSlots,
  isLocalDate,
  localDateSpanToUtc,
  localToday,
  type SlotQuery,
} from "./slots";

const iso = (dates: Date[]) => dates.map((date) => date.toISOString());

const base: SlotQuery = {
  timeZone: "UTC",
  rules: [{ weekday: 1, startMinute: 9 * 60, endMinute: 11 * 60 }],
  blocked: [],
  durationMinutes: 30,
  fromDate: "2027-03-01", // Monday
  toDate: "2027-03-01",
  now: new Date("2027-01-01T00:00:00Z"),
};

describe("generateSlots", () => {
  it("splits an interval by service duration", () => {
    expect(iso(generateSlots(base))).toEqual([
      "2027-03-01T09:00:00.000Z",
      "2027-03-01T09:30:00.000Z",
      "2027-03-01T10:00:00.000Z",
      "2027-03-01T10:30:00.000Z",
    ]);
  });

  it("drops a final slot that would run past the interval", () => {
    const slots = generateSlots({ ...base, durationMinutes: 45 });
    expect(iso(slots)).toEqual([
      "2027-03-01T09:00:00.000Z",
      "2027-03-01T09:45:00.000Z",
    ]);
  });

  it("uses a custom step", () => {
    const slots = generateSlots({
      ...base,
      durationMinutes: 60,
      stepMinutes: 30,
    });
    expect(iso(slots)).toEqual([
      "2027-03-01T09:00:00.000Z",
      "2027-03-01T09:30:00.000Z",
      "2027-03-01T10:00:00.000Z",
    ]);
  });

  it("only uses rules for the matching weekday", () => {
    const slots = generateSlots({
      ...base,
      fromDate: "2027-03-02", // Tuesday
      toDate: "2027-03-02",
    });
    expect(slots).toEqual([]);
  });

  it("removes slots that overlap blocked ranges (partial overlaps too)", () => {
    const slots = generateSlots({
      ...base,
      blocked: [
        {
          startsAt: new Date("2027-03-01T09:15:00Z"),
          endsAt: new Date("2027-03-01T09:45:00Z"),
        },
      ],
    });
    expect(iso(slots)).toEqual([
      "2027-03-01T10:00:00.000Z",
      "2027-03-01T10:30:00.000Z",
    ]);
  });

  it("treats ranges as half-open: back-to-back is allowed", () => {
    const slots = generateSlots({
      ...base,
      blocked: [
        {
          startsAt: new Date("2027-03-01T09:00:00Z"),
          endsAt: new Date("2027-03-01T09:30:00Z"),
        },
      ],
    });
    expect(iso(slots)[0]).toBe("2027-03-01T09:30:00.000Z");
  });

  it("respects now and minimum notice", () => {
    const slots = generateSlots({
      ...base,
      now: new Date("2027-03-01T09:10:00Z"),
      minNoticeMinutes: 30,
    });
    expect(iso(slots)).toEqual([
      "2027-03-01T10:00:00.000Z",
      "2027-03-01T10:30:00.000Z",
    ]);
  });

  it("merges several intervals per day without duplicates", () => {
    const slots = generateSlots({
      ...base,
      rules: [
        { weekday: 1, startMinute: 14 * 60, endMinute: 15 * 60 },
        { weekday: 1, startMinute: 9 * 60, endMinute: 10 * 60 },
      ],
    });
    expect(iso(slots)).toEqual([
      "2027-03-01T09:00:00.000Z",
      "2027-03-01T09:30:00.000Z",
      "2027-03-01T14:00:00.000Z",
      "2027-03-01T14:30:00.000Z",
    ]);
  });

  it("converts clinic wall-clock time to UTC", () => {
    const slots = generateSlots({
      ...base,
      timeZone: "Asia/Beirut", // UTC+2 in winter
      durationMinutes: 60,
    });
    expect(iso(slots)).toEqual([
      "2027-03-01T07:00:00.000Z",
      "2027-03-01T08:00:00.000Z",
    ]);
  });

  it("keeps 09:00 local across the spring-forward DST change", () => {
    // New York: 2027-03-14 is the DST start (02:00 -> 03:00).
    const rules = [
      { weekday: 6, startMinute: 9 * 60, endMinute: 10 * 60 },
      { weekday: 0, startMinute: 9 * 60, endMinute: 10 * 60 },
    ] as const;
    const slots = generateSlots({
      ...base,
      timeZone: "America/New_York",
      rules,
      durationMinutes: 60,
      fromDate: "2027-03-13",
      toDate: "2027-03-14",
    });
    expect(iso(slots)).toEqual([
      "2027-03-13T14:00:00.000Z", // EST, UTC-5
      "2027-03-14T13:00:00.000Z", // EDT, UTC-4
    ]);
  });

  it("gives one hour less to an interval spanning the spring-forward gap", () => {
    const slots = generateSlots({
      ...base,
      timeZone: "America/New_York",
      rules: [{ weekday: 0, startMinute: 0, endMinute: 4 * 60 }],
      durationMinutes: 60,
      fromDate: "2027-03-14",
      toDate: "2027-03-14",
    });
    // 00:00-04:00 local is only 3 real hours on this day.
    expect(slots).toHaveLength(3);
  });

  it("gives one hour more to an interval spanning the fall-back change", () => {
    const slots = generateSlots({
      ...base,
      timeZone: "America/New_York",
      rules: [{ weekday: 0, startMinute: 0, endMinute: 4 * 60 }],
      durationMinutes: 60,
      fromDate: "2027-11-07",
      toDate: "2027-11-07",
    });
    expect(slots).toHaveLength(5);
  });

  it("supports an interval ending at midnight", () => {
    const slots = generateSlots({
      ...base,
      rules: [{ weekday: 1, startMinute: 23 * 60, endMinute: 24 * 60 }],
      durationMinutes: 60,
    });
    expect(iso(slots)).toEqual(["2027-03-01T23:00:00.000Z"]);
  });

  it("covers a multi-day range", () => {
    const slots = generateSlots({
      ...base,
      toDate: "2027-03-08",
    });
    expect(slots).toHaveLength(8);
  });

  it("rejects non-positive durations", () => {
    expect(() => generateSlots({ ...base, durationMinutes: 0 })).toThrow(
      RangeError,
    );
  });
});

describe("local date helpers", () => {
  it("returns today in the clinic timezone", () => {
    const now = new Date("2027-03-01T23:30:00Z");
    expect(localToday(now, "UTC")).toBe("2027-03-01");
    expect(localToday(now, "Asia/Beirut")).toBe("2027-03-02");
  });

  it("adds days across month ends", () => {
    expect(addLocalDays("2027-02-27", 2)).toBe("2027-03-01");
  });

  it("validates dates", () => {
    expect(isLocalDate("2027-02-29")).toBe(false);
    expect(isLocalDate("2028-02-29")).toBe(true);
    expect(isLocalDate("tomorrow")).toBe(false);
  });

  it("converts a local date span to a UTC range", () => {
    const range = localDateSpanToUtc("2027-03-01", "2027-03-01", "Asia/Beirut");
    expect(range.startsAt.toISOString()).toBe("2027-02-28T22:00:00.000Z");
    expect(range.endsAt.toISOString()).toBe("2027-03-01T22:00:00.000Z");
  });
});
