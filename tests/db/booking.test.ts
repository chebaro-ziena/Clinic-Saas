import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import type { BookingInput } from "@/features/booking/schemas";
import {
  bookAppointment,
  BookingNotAllowedError,
  getAvailableSlots,
  getBookingDetails,
  getPublicClinic,
  type PublicClinic,
} from "@/features/booking/service";
import {
  IdempotencyConflictError,
  SlotUnavailableError,
} from "@/lib/db/errors";
import { toClinicId, withSystem, withTenant } from "@/lib/db/tenant";
import { addLocalDays, localToday } from "@/lib/scheduling/slots";
import { unique } from "./helpers";

type Setup = {
  clinic: PublicClinic;
  doctorId: string;
  serviceId: string;
  hiddenServiceId: string;
};

const ALL_WEEK = [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({
  weekday,
  startMinute: 9 * 60,
  endMinute: 17 * 60,
}));

/** A UTC clinic open 09:00-17:00 every day, with one bookable and one hidden service. */
const setupClinic = async (): Promise<Setup> => {
  const slug = unique("book");
  const ids = await withSystem(async (tx) => {
    const clinic = await tx.clinic.create({
      data: { name: "Booking clinic", slug, timezone: "UTC" },
    });
    const doctor = await tx.doctor.create({
      data: { clinicId: clinic.id, name: "Dr Book" },
    });
    await tx.availabilityRule.createMany({
      data: ALL_WEEK.map((rule) => ({
        ...rule,
        clinicId: clinic.id,
        doctorId: doctor.id,
      })),
    });
    const service = await tx.service.create({
      data: { clinicId: clinic.id, name: "Checkup", durationMinutes: 30 },
    });
    const hidden = await tx.service.create({
      data: {
        clinicId: clinic.id,
        name: "Hidden",
        durationMinutes: 30,
        active: false,
      },
    });
    return { serviceId: service.id, hiddenServiceId: hidden.id };
  });
  const clinic = await getPublicClinic(slug);
  const doctorId = clinic?.doctors[0]?.id;
  if (!clinic || !doctorId) throw new Error("fixture clinic not found");
  return { clinic, doctorId, ...ids };
};

/** A date inside the booking window, two days from now. */
const day = (offset = 2) => addLocalDays(localToday(new Date(), "UTC"), offset);
const slotAt = (time: string, offset = 2) =>
  new Date(`${day(offset)}T${time}:00Z`);

const input = (
  setup: Setup,
  overrides: Partial<BookingInput> = {},
): BookingInput => ({
  serviceId: setup.serviceId,
  doctorId: setup.doctorId,
  startsAt: slotAt("10:00"),
  name: "Pat Patient",
  email: `${unique("pat")}@x.io`,
  phone: null,
  notes: null,
  idempotencyKey: randomUUID(),
  ...overrides,
});

const countAppointments = (setup: Setup) =>
  withTenant({ clinicId: setup.clinic.id }, (tx) =>
    tx.appointment.count({ where: { clinicId: setup.clinic.id } }),
  );

let setup: Setup;

beforeAll(async () => {
  setup = await setupClinic();
});

describe("public clinic lookup", () => {
  it("finds a clinic by slug with only bookable services", async () => {
    expect(setup.clinic.doctors.map((doctor) => doctor.name)).toEqual([
      "Dr Book",
    ]);
    expect(setup.clinic.services.map((service) => service.name)).toEqual([
      "Checkup",
    ]);
  });

  it("returns null for unknown or soft-deleted clinics", async () => {
    expect(await getPublicClinic(unique("missing"))).toBeNull();
    const other = await setupClinic();
    await withSystem((tx) =>
      tx.clinic.update({
        where: { id: other.clinic.id },
        data: { deletedAt: new Date() },
      }),
    );
    expect(await getPublicClinic(other.clinic.slug)).toBeNull();
  });
});

describe("available slots", () => {
  const slotsFor = (target: Setup, date = day(3)) =>
    getAvailableSlots({
      clinicId: target.clinic.id,
      timeZone: "UTC",
      doctorId: target.doctorId,
      durationMinutes: 30,
      date,
      now: new Date(),
    });

  it("lists the working day in 30-minute steps", async () => {
    const own = await setupClinic();
    expect(await slotsFor(own)).toHaveLength(16);
  });

  it("hides booked times and time off", async () => {
    const own = await setupClinic();
    await bookAppointment(
      own.clinic,
      input(own, { startsAt: slotAt("09:00", 3) }),
    );
    await withTenant({ clinicId: own.clinic.id }, (tx) =>
      tx.timeOff.create({
        data: {
          clinicId: own.clinic.id,
          doctorId: own.doctorId,
          startsAt: slotAt("12:00", 3),
          endsAt: slotAt("17:00", 3),
        },
      }),
    );
    const slots = (await slotsFor(own)).map((slot) => slot.toISOString());
    expect(slots).toHaveLength(5);
    expect(slots[0]).toBe(slotAt("09:30", 3).toISOString());
  });

  it("returns nothing outside the booking window", async () => {
    expect(await slotsFor(setup, day(-1))).toEqual([]);
    expect(await slotsFor(setup, day(60))).toEqual([]);
  });
});

describe("bookAppointment", () => {
  it("creates a confirmed appointment and the patient", async () => {
    const request = input(setup, { startsAt: slotAt("11:00") });
    const result = await bookAppointment(setup.clinic, request);
    expect(result.created).toBe(true);

    const details = await getBookingDetails(
      setup.clinic.id,
      result.appointmentId,
    );
    expect(details?.status).toBe("CONFIRMED");
    expect(details?.endsAt.getTime()).toBe(
      request.startsAt.getTime() + 30 * 60_000,
    );
    expect(details?.patient.email).toBe(request.email);
  });

  it("replays a retried request with the same key instead of booking twice", async () => {
    const own = await setupClinic();
    const request = input(own);
    const first = await bookAppointment(own.clinic, request);
    const retry = await bookAppointment(own.clinic, request);
    expect(retry.appointmentId).toBe(first.appointmentId);
    expect(retry.created).toBe(false);
    expect(await countAppointments(own)).toBe(1);
  });

  it("handles a concurrent double submit with one key exactly once", async () => {
    const own = await setupClinic();
    const request = input(own);
    const results = await Promise.all(
      Array.from({ length: 4 }, () => bookAppointment(own.clinic, request)),
    );
    expect(new Set(results.map((result) => result.appointmentId)).size).toBe(1);
    expect(results.filter((result) => result.created)).toHaveLength(1);
    expect(await countAppointments(own)).toBe(1);
  });

  it("rejects reusing a key for a different booking", async () => {
    const request = input(setup, { startsAt: slotAt("12:00") });
    await bookAppointment(setup.clinic, request);
    await expect(
      bookAppointment(setup.clinic, {
        ...request,
        startsAt: slotAt("12:30"),
      }),
    ).rejects.toBeInstanceOf(IdempotencyConflictError);
  });

  it("lets exactly one of many patients win the same slot", async () => {
    const own = await setupClinic();
    const attempts = await Promise.allSettled(
      Array.from({ length: 6 }, () => bookAppointment(own.clinic, input(own))),
    );
    const won = attempts.filter((attempt) => attempt.status === "fulfilled");
    const lost = attempts.filter(
      (attempt): attempt is PromiseRejectedResult =>
        attempt.status === "rejected",
    );
    expect(won).toHaveLength(1);
    expect(
      lost.every((attempt) => attempt.reason instanceof SlotUnavailableError),
    ).toBe(true);
    expect(await countAppointments(own)).toBe(1);
  });

  it("rejects times outside availability, in the past or off-grid", async () => {
    const cases = [
      slotAt("08:00"), // before opening
      slotAt("16:45"), // would end after closing
      slotAt("10:10"), // not on the slot grid
      slotAt("10:00", -1), // yesterday
    ];
    for (const startsAt of cases) {
      await expect(
        bookAppointment(setup.clinic, input(setup, { startsAt })),
      ).rejects.toBeInstanceOf(SlotUnavailableError);
    }
  });

  it("refuses hidden services and services from another clinic", async () => {
    const other = await setupClinic();
    await expect(
      bookAppointment(
        setup.clinic,
        input(setup, { serviceId: setup.hiddenServiceId }),
      ),
    ).rejects.toBeInstanceOf(BookingNotAllowedError);
    await expect(
      bookAppointment(
        setup.clinic,
        input(setup, { serviceId: other.serviceId }),
      ),
    ).rejects.toBeInstanceOf(BookingNotAllowedError);
  });

  it("reuses the patient for the same email in any case, even concurrently", async () => {
    const own = await setupClinic();
    const email = `${unique("same")}@x.io`;
    await Promise.all(
      ["13:00", "13:30", "14:00"].map((time, index) =>
        bookAppointment(
          own.clinic,
          input(own, {
            startsAt: slotAt(time),
            email: index === 0 ? email.toUpperCase() : email,
          }),
        ),
      ),
    );
    const patients = await withTenant({ clinicId: own.clinic.id }, (tx) =>
      tx.patient.count({ where: { clinicId: own.clinic.id } }),
    );
    expect(patients).toBe(1);
  });

  it("does not expose a booking through another clinic", async () => {
    const result = await bookAppointment(
      setup.clinic,
      input(setup, { startsAt: slotAt("15:00") }),
    );
    const other = await setupClinic();
    expect(
      await getBookingDetails(
        toClinicId(other.clinic.id),
        result.appointmentId,
      ),
    ).toBeNull();
  });
});
