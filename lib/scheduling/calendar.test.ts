import { describe, expect, it } from "vitest";
import {
  groupByLocalDate,
  isToday,
  localWeekDates,
  startOfLocalWeek,
  toLocalDate,
} from "./calendar";

describe("weeks", () => {
  it("starts weeks on Monday", () => {
    expect(startOfLocalWeek("2027-03-03")).toBe("2027-03-01"); // Wed
    expect(startOfLocalWeek("2027-03-01")).toBe("2027-03-01"); // Mon
    expect(startOfLocalWeek("2027-03-07")).toBe("2027-03-01"); // Sun
  });

  it("crosses month and year ends", () => {
    expect(startOfLocalWeek("2027-01-01")).toBe("2026-12-28");
    expect(localWeekDates("2027-01-01")).toEqual([
      "2026-12-28",
      "2026-12-29",
      "2026-12-30",
      "2026-12-31",
      "2027-01-01",
      "2027-01-02",
      "2027-01-03",
    ]);
  });
});

describe("local dates", () => {
  it("uses the clinic timezone, not UTC", () => {
    const lateEvening = new Date("2027-03-01T22:30:00Z");
    expect(toLocalDate(lateEvening, "UTC")).toBe("2027-03-01");
    expect(toLocalDate(lateEvening, "Asia/Beirut")).toBe("2027-03-02");
    expect(toLocalDate(lateEvening, "America/New_York")).toBe("2027-03-01");
  });

  it("groups by local date and keeps empty days", () => {
    const items = [
      { id: "a", startsAt: new Date("2027-03-01T08:00:00Z") },
      { id: "b", startsAt: new Date("2027-03-01T22:30:00Z") }, // Mar 2 in Beirut
      { id: "c", startsAt: new Date("2027-03-10T08:00:00Z") }, // outside dates
    ];
    const groups = groupByLocalDate(
      items,
      ["2027-03-01", "2027-03-02", "2027-03-03"],
      "Asia/Beirut",
    );
    expect(groups.get("2027-03-01")?.map((item) => item.id)).toEqual(["a"]);
    expect(groups.get("2027-03-02")?.map((item) => item.id)).toEqual(["b"]);
    expect(groups.get("2027-03-03")).toEqual([]);
    expect(groups.size).toBe(3);
  });

  it("knows today in the clinic timezone", () => {
    const now = new Date("2027-03-01T23:30:00Z");
    expect(isToday("2027-03-02", "Asia/Beirut", now)).toBe(true);
    expect(isToday("2027-03-01", "Asia/Beirut", now)).toBe(false);
  });
});
