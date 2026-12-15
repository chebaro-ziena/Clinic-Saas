import { describe, expect, it } from "vitest";
import { calendarHref, resolveCalendar } from "./view";

const now = new Date("2027-03-03T10:00:00Z"); // Wednesday

describe("resolveCalendar", () => {
  it("defaults to this week in the clinic timezone", () => {
    const calendar = resolveCalendar({}, "UTC", now);
    expect(calendar.view).toBe("week");
    expect(calendar.date).toBe("2027-03-03");
    expect(calendar.dates[0]).toBe("2027-03-01");
    expect(calendar.dates).toHaveLength(7);
    expect(calendar.range.from.toISOString()).toBe("2027-03-01T00:00:00.000Z");
    expect(calendar.range.to.toISOString()).toBe("2027-03-08T00:00:00.000Z");
    expect(calendar.previous).toBe("2027-02-24");
    expect(calendar.next).toBe("2027-03-10");
  });

  it("covers one local day in day view", () => {
    const calendar = resolveCalendar(
      { view: "day", date: "2027-03-05" },
      "Asia/Beirut",
      now,
    );
    expect(calendar.dates).toEqual(["2027-03-05"]);
    expect(calendar.range.from.toISOString()).toBe("2027-03-04T22:00:00.000Z");
    expect(calendar.range.to.toISOString()).toBe("2027-03-05T22:00:00.000Z");
    expect(calendar.previous).toBe("2027-03-04");
    expect(calendar.next).toBe("2027-03-06");
  });

  it("falls back on invalid input", () => {
    const calendar = resolveCalendar(
      { view: "month", date: "2027-02-30" },
      "UTC",
      now,
    );
    expect(calendar.view).toBe("week");
    expect(calendar.date).toBe("2027-03-03");
  });

  it("builds links", () => {
    expect(calendarHref("day", "2027-03-05")).toBe(
      "/dashboard/appointments?view=day&date=2027-03-05",
    );
    expect(calendarHref("week", "2027-03-05", "doc1")).toBe(
      "/dashboard/appointments?view=week&date=2027-03-05&doctor=doc1",
    );
  });
});
