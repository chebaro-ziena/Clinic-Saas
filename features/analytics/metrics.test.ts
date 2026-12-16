import { describe, expect, it } from "vitest";
import {
  parseRange,
  rangeDates,
  summarizeAppointments,
  type AnalyticsAppointment,
} from "./metrics";

const TZ = "Asia/Beirut"; // UTC+2 in December
const row = (
  overrides: Partial<AnalyticsAppointment> & { startsAt: Date },
): AnalyticsAppointment => ({
  status: "COMPLETED",
  serviceId: "s1",
  doctorId: "d1",
  patientId: "p1",
  ...overrides,
});

describe("parseRange", () => {
  it("accepts the offered ranges and falls back to 30 days", () => {
    expect(parseRange("7")).toBe(7);
    expect(parseRange("90")).toBe(90);
    expect(parseRange("365")).toBe(30);
    expect(parseRange(undefined)).toBe(30);
    expect(parseRange(["7"])).toBe(30);
  });
});

describe("rangeDates", () => {
  it("lists every local day ending today, across a month boundary", () => {
    expect(rangeDates("2026-12-02", 7)).toEqual([
      "2026-11-26",
      "2026-11-27",
      "2026-11-28",
      "2026-11-29",
      "2026-11-30",
      "2026-12-01",
      "2026-12-02",
    ]);
  });
});

describe("summarizeAppointments", () => {
  const dates = rangeDates("2026-12-10", 7);
  const prices = new Map([
    ["s1", 5000],
    ["s2", 12000],
  ]);

  it("counts statuses, rates, revenue and breakdowns", () => {
    const metrics = summarizeAppointments({
      appointments: [
        row({ startsAt: new Date("2026-12-08T08:00:00Z") }),
        row({ startsAt: new Date("2026-12-08T09:00:00Z"), serviceId: "s2" }),
        row({ startsAt: new Date("2026-12-09T09:00:00Z"), status: "NO_SHOW" }),
        row({
          startsAt: new Date("2026-12-09T10:00:00Z"),
          status: "CANCELLED",
          serviceId: "s2",
        }),
        row({
          startsAt: new Date("2026-12-10T10:00:00Z"),
          status: "CONFIRMED",
          doctorId: "d2",
        }),
      ],
      firstVisits: new Map(),
      priceCents: prices,
      dates,
      timeZone: TZ,
    });
    expect(metrics.booked).toBe(5);
    expect(metrics.byStatus).toMatchObject({
      COMPLETED: 2,
      NO_SHOW: 1,
      CANCELLED: 1,
      CONFIRMED: 1,
    });
    expect(metrics.noShowRate).toBeCloseTo(1 / 3);
    expect(metrics.cancellationRate).toBeCloseTo(1 / 5);
    expect(metrics.revenueCents).toBe(17000);
    expect(metrics.services).toEqual([
      { id: "s1", count: 3, revenueCents: 5000 },
      { id: "s2", count: 1, revenueCents: 12000 },
    ]);
    expect(metrics.doctors.map(({ id, count }) => [id, count])).toEqual([
      ["d1", 3],
      ["d2", 1],
    ]);
  });

  it("buckets by the clinic's local day and skips cancelled ones", () => {
    const metrics = summarizeAppointments({
      appointments: [
        // 23:30 UTC on Dec 9 is Dec 10 in Beirut.
        row({ startsAt: new Date("2026-12-09T23:30:00Z") }),
        row({
          startsAt: new Date("2026-12-10T08:00:00Z"),
          status: "CANCELLED",
        }),
      ],
      firstVisits: new Map(),
      priceCents: prices,
      dates,
      timeZone: TZ,
    });
    expect(metrics.daily).toHaveLength(7);
    expect(metrics.daily.at(-1)).toEqual({ date: "2026-12-10", count: 1 });
    expect(metrics.daily.at(-2)).toEqual({ date: "2026-12-09", count: 0 });
  });

  it("counts a patient as new only when their first visit is in range", () => {
    const metrics = summarizeAppointments({
      appointments: [
        row({ startsAt: new Date("2026-12-08T08:00:00Z"), patientId: "new" }),
        row({ startsAt: new Date("2026-12-09T08:00:00Z"), patientId: "new" }),
        row({ startsAt: new Date("2026-12-09T09:00:00Z"), patientId: "old" }),
      ],
      firstVisits: new Map([
        ["new", new Date("2026-12-08T08:00:00Z")],
        ["old", new Date("2026-10-01T08:00:00Z")],
      ]),
      priceCents: prices,
      dates,
      timeZone: TZ,
    });
    expect(metrics.newPatients).toBe(1);
  });

  it("has no rates when there is nothing to divide by", () => {
    const metrics = summarizeAppointments({
      appointments: [],
      firstVisits: new Map(),
      priceCents: prices,
      dates,
      timeZone: TZ,
    });
    expect(metrics.noShowRate).toBeNull();
    expect(metrics.cancellationRate).toBeNull();
    expect(metrics.daily.every(({ count }) => count === 0)).toBe(true);
  });
});
