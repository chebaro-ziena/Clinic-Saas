import { describe, expect, it } from "vitest";
import { buildIcs } from "./ics";

const event = {
  uid: "appt-1@clinicsaas",
  startsAt: new Date("2027-03-01T09:00:00Z"),
  endsAt: new Date("2027-03-01T09:30:00Z"),
  summary: "Checkup, Smile Clinic",
  description: "Line one\nLine two; with, punctuation",
  location: "Main St 1",
  organizerName: "Smile Clinic",
  organizerEmail: "no-reply@example.com",
  now: new Date("2027-02-01T12:00:00Z"),
};

describe("buildIcs", () => {
  it("writes UTC times and required fields with CRLF endings", () => {
    const ics = buildIcs(event);
    expect(ics).toContain("DTSTART:20270301T090000Z\r\n");
    expect(ics).toContain("DTEND:20270301T093000Z\r\n");
    expect(ics).toContain("DTSTAMP:20270201T120000Z\r\n");
    expect(ics).toContain("UID:appt-1@clinicsaas\r\n");
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
  });

  it("escapes text values", () => {
    expect(buildIcs(event)).toContain(
      "DESCRIPTION:Line one\\nLine two\\; with\\, punctuation",
    );
    expect(buildIcs(event)).toContain("SUMMARY:Checkup\\, Smile Clinic");
  });

  it("folds long lines at 75 octets", () => {
    const ics = buildIcs({ ...event, description: "é".repeat(100) });
    for (const line of ics.split("\r\n")) {
      expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    }
    expect(ics).toContain("\r\n ");
  });

  it("omits optional fields", () => {
    const ics = buildIcs({
      ...event,
      description: undefined,
      location: undefined,
    });
    expect(ics).not.toContain("DESCRIPTION");
    expect(ics).not.toContain("LOCATION");
  });
});
