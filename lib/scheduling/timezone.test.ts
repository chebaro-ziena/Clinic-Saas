import { describe, expect, it } from "vitest";
import { isValidTimeZone, utcToZonedLocal, zonedLocalToUtc } from "./timezone";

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
