import { describe, expect, it } from "vitest";
import { checkTransition, nextStatuses } from "./status";

const now = new Date("2027-03-01T12:00:00Z");
const past = new Date("2027-03-01T09:00:00Z");
const future = new Date("2027-03-02T09:00:00Z");

describe("checkTransition", () => {
  it("allows the normal flow", () => {
    expect(
      checkTransition("PENDING", "CONFIRMED", { startsAt: future, now }),
    ).toEqual({ allowed: true });
    expect(
      checkTransition("CONFIRMED", "COMPLETED", { startsAt: past, now }),
    ).toEqual({ allowed: true });
    expect(
      checkTransition("CONFIRMED", "CANCELLED", { startsAt: future, now }),
    ).toEqual({ allowed: true });
  });

  it("only records outcomes after the start time", () => {
    const result = checkTransition("CONFIRMED", "NO_SHOW", {
      startsAt: future,
      now,
    });
    expect(result.allowed).toBe(false);
  });

  it("lets staff fix a wrong outcome", () => {
    expect(
      checkTransition("COMPLETED", "NO_SHOW", { startsAt: past, now }).allowed,
    ).toBe(true);
  });

  it("never re-opens a cancelled or finished appointment", () => {
    for (const from of ["CANCELLED", "COMPLETED", "NO_SHOW"] as const) {
      expect(
        checkTransition(from, "CONFIRMED", { startsAt: future, now }).allowed,
      ).toBe(false);
    }
  });

  it("rejects no-op changes", () => {
    expect(
      checkTransition("CONFIRMED", "CONFIRMED", { startsAt: past, now })
        .allowed,
    ).toBe(false);
  });
});

describe("nextStatuses", () => {
  it("offers outcomes only for started appointments", () => {
    expect(nextStatuses("CONFIRMED", future, now)).toEqual(["CANCELLED"]);
    expect(nextStatuses("CONFIRMED", past, now)).toEqual([
      "COMPLETED",
      "NO_SHOW",
      "CANCELLED",
    ]);
    expect(nextStatuses("CANCELLED", past, now)).toEqual([]);
  });
});
