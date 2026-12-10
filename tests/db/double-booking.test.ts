import { beforeAll, describe, expect, it } from "vitest";
import { isOverlapViolation } from "@/lib/db/errors";
import { withSystem, withTenant } from "@/lib/db/tenant";
import { at, createClinicFixture, type Fixture } from "./helpers";

let clinic: Fixture;
let otherClinic: Fixture;

const book = (
  fixture: Fixture,
  startsAt: Date,
  endsAt: Date,
  doctorId = fixture.doctorId,
) =>
  withTenant({ clinicId: fixture.clinicId }, (tx) =>
    tx.appointment.create({
      data: {
        clinicId: fixture.clinicId,
        doctorId,
        serviceId: fixture.serviceId,
        patientId: fixture.patientId,
        startsAt,
        endsAt,
      },
    }),
  );

beforeAll(async () => {
  clinic = await createClinicFixture();
  otherClinic = await createClinicFixture();
});

describe("double-booking protection", () => {
  it("rejects a partially overlapping slot for the same doctor", async () => {
    await book(clinic, at("2030-01-01T10:00:00"), at("2030-01-01T10:30:00"));
    const error = await book(
      clinic,
      at("2030-01-01T10:15:00"),
      at("2030-01-01T10:45:00"),
    ).catch((caught: unknown) => caught);
    expect(isOverlapViolation(error)).toBe(true);
  });

  it("allows back-to-back slots", async () => {
    await book(clinic, at("2030-01-02T10:00:00"), at("2030-01-02T10:30:00"));
    await expect(
      book(clinic, at("2030-01-02T10:30:00"), at("2030-01-02T11:00:00")),
    ).resolves.toBeDefined();
  });

  it("lets exactly one of many concurrent requests win the same slot", async () => {
    const attempts = await Promise.allSettled(
      Array.from({ length: 8 }, () =>
        book(clinic, at("2030-01-03T09:00:00"), at("2030-01-03T09:30:00")),
      ),
    );
    const fulfilled = attempts.filter(
      (attempt) => attempt.status === "fulfilled",
    );
    const rejected = attempts.filter(
      (attempt): attempt is PromiseRejectedResult =>
        attempt.status === "rejected",
    );
    expect(fulfilled).toHaveLength(1);
    expect(
      rejected.every((attempt) => isOverlapViolation(attempt.reason)),
    ).toBe(true);
  });

  it("frees the slot when the appointment is cancelled or soft-deleted", async () => {
    const first = await book(
      clinic,
      at("2030-01-04T09:00:00"),
      at("2030-01-04T09:30:00"),
    );
    await withTenant({ clinicId: clinic.clinicId }, (tx) =>
      tx.appointment.update({
        where: { id: first.id },
        data: { status: "CANCELLED" },
      }),
    );
    const second = await book(
      clinic,
      at("2030-01-04T09:00:00"),
      at("2030-01-04T09:30:00"),
    );
    await withTenant({ clinicId: clinic.clinicId }, (tx) =>
      tx.appointment.update({
        where: { id: second.id },
        data: { deletedAt: new Date() },
      }),
    );
    await expect(
      book(clinic, at("2030-01-04T09:00:00"), at("2030-01-04T09:30:00")),
    ).resolves.toBeDefined();
  });

  it("rejects using a doctor from another clinic (composite FK)", async () => {
    await expect(
      withSystem((tx) =>
        tx.appointment.create({
          data: {
            clinicId: clinic.clinicId,
            doctorId: otherClinic.doctorId,
            serviceId: clinic.serviceId,
            patientId: clinic.patientId,
            startsAt: at("2030-01-05T09:00:00"),
            endsAt: at("2030-01-05T09:30:00"),
          },
        }),
      ),
    ).rejects.toThrow();
  });
});
