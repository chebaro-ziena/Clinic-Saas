import { describe, expect, it } from "vitest";
import {
  formatInTimeZone,
  formatDateInZone,
  formatLocalDateLabel,
  formatTimeInZone,
  isValidTimeZone,
  utcToZonedLocal,
  zonedLocalToUtc,
} from "./timezone";

describe("timezone helpers", () => {
  it("validates IANA zones", () => {
    expect(isValidTimeZone("Asia/Beirut")).toBe(true);
    expect(isValidTimeZone("Mars/Base")).toBe(false);
  });

  it("converts clinic wall-clock time to UTC", () => {
    expect(
      zonedLocalToUtc("2027-01-15T09:00", "Asia/Dubai").toISOString(),
    ).toBe("2027-01-15T05:00:00.000Z");
    expect(
      zonedLocalToUtc("2027-07-15T09:00", "Europe/London").toISOString(),
    ).toBe("2027-07-15T08:00:00.000Z");
  });

  it("round-trips UTC back to clinic wall-clock time", () => {
    const utc = zonedLocalToUtc("2027-03-10T14:45", "America/New_York");
    expect(utcToZonedLocal(utc, "America/New_York")).toBe("2027-03-10T14:45");
  });

  it("rejects malformed input", () => {
    expect(() => zonedLocalToUtc("2027-03-10 14:45", "UTC")).toThrow(
      RangeError,
    );
  });
});

describe("display helpers", () => {
  it("formats a UTC instant as clinic wall-clock time", () => {
    const date = new Date("2027-03-01T07:00:00Z");
    expect(formatTimeInZone(date, "Asia/Beirut")).toBe("09:00");
    expect(formatTimeInZone(date, "UTC")).toBe("07:00");
  });

  it("formats a calendar date in the clinic timezone", () => {
    const lateEvening = new Date("2027-03-01T22:30:00Z");
    expect(formatDateInZone(lateEvening, "Asia/Beirut")).toBe("Mar 2, 2027");
    expect(formatDateInZone(lateEvening, "UTC")).toBe("Mar 1, 2027");
  });

  it("labels a calendar date without shifting it", () => {
    expect(formatLocalDateLabel("2027-03-01")).toBe("Mon 1 Mar");
  });

  it("names months and weekdays in Arabic, keeping the same instant", () => {
    const date = new Date("2027-03-01T07:00:00Z");
    expect(formatDateInZone(date, "Asia/Beirut", "ar")).toBe("مارس 1, 2027");
    expect(formatLocalDateLabel("2027-03-01", "ar")).toBe("اثنين 1 مارس");
    expect(formatInTimeZone(date, "Asia/Beirut", "ar")).toContain("09:00");
    expect(formatInTimeZone(date, "Asia/Beirut", "en")).toBe(
      "Mon, Mar 1, 2027 09:00",
    );
  });
});
