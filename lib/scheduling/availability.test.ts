import { describe, expect, it } from "vitest";
import {
  defaultSchedule,
  emptySchedule,
  findScheduleProblem,
  rulesToSchedule,
  scheduleToRules,
} from "./availability";

describe("findScheduleProblem", () => {
  it("accepts the default schedule and an empty week", () => {
    expect(findScheduleProblem(defaultSchedule())).toBeNull();
    expect(findScheduleProblem(emptySchedule())).toBeNull();
  });

  it("accepts back-to-back intervals", () => {
    const schedule = emptySchedule();
    schedule[1] = [
      { startMinute: 540, endMinute: 720 },
      { startMinute: 720, endMinute: 1020 },
    ];
    expect(findScheduleProblem(schedule)).toBeNull();
  });

  it("rejects overlapping intervals regardless of order", () => {
    const schedule = emptySchedule();
    schedule[2] = [
      { startMinute: 780, endMinute: 900 },
      { startMinute: 540, endMinute: 800 },
    ];
    expect(findScheduleProblem(schedule)).toMatch(/Tuesday.*overlaps/);
  });

  it("rejects intervals that end before they start or leave the day", () => {
    const reversed = emptySchedule();
    reversed[3] = [{ startMinute: 600, endMinute: 600 }];
    expect(findScheduleProblem(reversed)).toMatch(/Wednesday/);

    const outOfDay = emptySchedule();
    outOfDay[0] = [{ startMinute: 1400, endMinute: 1441 }];
    expect(findScheduleProblem(outOfDay)).toMatch(/Sunday/);
  });
});

describe("rules <-> schedule", () => {
  it("round-trips and sorts intervals", () => {
    const schedule = emptySchedule();
    schedule[5] = [
      { startMinute: 840, endMinute: 960 },
      { startMinute: 480, endMinute: 720 },
    ];
    const rules = scheduleToRules(schedule);
    expect(rules).toEqual([
      { weekday: 5, startMinute: 480, endMinute: 720 },
      { weekday: 5, startMinute: 840, endMinute: 960 },
    ]);
    expect(rulesToSchedule(rules)[5]).toEqual(
      rules.map(({ startMinute, endMinute }) => ({ startMinute, endMinute })),
    );
  });

  it("ignores invalid weekdays from the database", () => {
    expect(
      rulesToSchedule([{ weekday: 9, startMinute: 0, endMinute: 60 }]),
    ).toEqual(emptySchedule());
  });
});
