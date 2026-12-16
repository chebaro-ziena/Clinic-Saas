import { describe, expect, it } from "vitest";
import { canPatientChange, isReminderDue, reminderAt } from "./patient-policy";

const at = (iso: string) => new Date(`${iso}Z`);
const startsAt = at("2026-12-20T10:00:00");

describe("canPatientChange", () => {
  it("allows changes until 24 hours before the start", () => {
    expect(canPatientChange(startsAt, at("2026-12-19T10:00:00"))).toBe(true);
    expect(canPatientChange(startsAt, at("2026-12-19T10:00:01"))).toBe(false);
    expect(canPatientChange(startsAt, at("2026-12-21T10:00:00"))).toBe(false);
  });
});

describe("isReminderDue", () => {
  const bookedEarly = at("2026-12-10T08:00:00");

  it("is due from 24 hours before until the start", () => {
    expect(reminderAt(startsAt)).toEqual(at("2026-12-19T10:00:00"));
    expect(
      isReminderDue(
        { startsAt, createdAt: bookedEarly },
        at("2026-12-19T09:59:59"),
      ),
    ).toBe(false);
    expect(
      isReminderDue(
        { startsAt, createdAt: bookedEarly },
        at("2026-12-19T10:00:00"),
      ),
    ).toBe(true);
    expect(
      isReminderDue(
        { startsAt, createdAt: bookedEarly },
        at("2026-12-20T09:30:00"),
      ),
    ).toBe(true);
    expect(
      isReminderDue(
        { startsAt, createdAt: bookedEarly },
        at("2026-12-20T10:00:00"),
      ),
    ).toBe(false);
  });

  it("skips appointments booked shortly before the reminder time", () => {
    // Booked 26 hours ahead: the reminder would land 2 hours after the confirmation.
    const late = at("2026-12-19T08:00:00");
    expect(
      isReminderDue({ startsAt, createdAt: late }, at("2026-12-19T12:00:00")),
    ).toBe(false);
    // Booked 30 hours ahead: 6 hours between confirmation and reminder.
    const enough = at("2026-12-19T04:00:00");
    expect(
      isReminderDue({ startsAt, createdAt: enough }, at("2026-12-19T12:00:00")),
    ).toBe(true);
  });
});
