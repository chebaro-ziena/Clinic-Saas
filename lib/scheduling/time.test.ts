import { describe, expect, it } from "vitest";
import { minutesToTime, timeToMinutes } from "./time";

describe("minutesToTime", () => {
  it("formats minutes as HH:mm", () => {
    expect(minutesToTime(0)).toBe("00:00");
    expect(minutesToTime(9 * 60 + 5)).toBe("09:05");
    expect(minutesToTime(1440)).toBe("24:00");
  });

  it("rejects out-of-range values", () => {
    expect(() => minutesToTime(-1)).toThrow(RangeError);
    expect(() => minutesToTime(1441)).toThrow(RangeError);
  });
});

describe("timeToMinutes", () => {
  it("parses HH:mm", () => {
    expect(timeToMinutes("00:00")).toBe(0);
    expect(timeToMinutes("13:30")).toBe(810);
  });

  it("rejects malformed input", () => {
    expect(() => timeToMinutes("24:00")).toThrow(RangeError);
    expect(() => timeToMinutes("9:00")).toThrow(RangeError);
  });
});
