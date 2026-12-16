import { describe, expect, it } from "vitest";
import { getClinicAnalytics } from "@/features/analytics/service";
import { withTenant } from "@/lib/db/tenant";
import { at, createClinicFixture } from "./helpers";

const dates = ["2030-03-01", "2030-03-02", "2030-03-03"];

describe("clinic analytics", () => {
  it("summarizes one clinic's range and ignores other clinics and deleted rows", async () => {
    const a = await createClinicFixture();
    const b = await createClinicFixture();
    await withTenant({ clinicId: a.clinicId }, async (tx) => {
      await tx.service.update({
        where: { id: a.serviceId },
        data: { priceCents: 4000 },
      });
      const base = {
        clinicId: a.clinicId,
        doctorId: a.doctorId,
        serviceId: a.serviceId,
        patientId: a.patientId,
      };
      await tx.appointment.createMany({
        data: [
          // Earlier visit: the patient is not new in the range.
          {
            ...base,
            startsAt: at("2030-02-01T09:00:00"),
            endsAt: at("2030-02-01T09:30:00"),
            status: "COMPLETED",
          },
          {
            ...base,
            startsAt: at("2030-03-01T09:00:00"),
            endsAt: at("2030-03-01T09:30:00"),
            status: "COMPLETED",
          },
          {
            ...base,
            startsAt: at("2030-03-02T09:00:00"),
            endsAt: at("2030-03-02T09:30:00"),
            status: "NO_SHOW",
          },
          {
            ...base,
            startsAt: at("2030-03-03T09:00:00"),
            endsAt: at("2030-03-03T09:30:00"),
            status: "CANCELLED",
          },
          {
            ...base,
            startsAt: at("2030-03-03T10:00:00"),
            endsAt: at("2030-03-03T10:30:00"),
            deletedAt: new Date(),
          },
          // Outside the range.
          {
            ...base,
            startsAt: at("2030-03-04T09:00:00"),
            endsAt: at("2030-03-04T09:30:00"),
          },
        ],
      });
    });
    await withTenant({ clinicId: b.clinicId }, (tx) =>
      tx.appointment.create({
        data: {
          clinicId: b.clinicId,
          doctorId: b.doctorId,
          serviceId: b.serviceId,
          patientId: b.patientId,
          startsAt: at("2030-03-02T09:00:00"),
          endsAt: at("2030-03-02T09:30:00"),
        },
      }),
    );

    const metrics = await getClinicAnalytics(a.clinicId, {
      dates,
      timeZone: "UTC",
    });
    expect(metrics.booked).toBe(3);
    expect(metrics.byStatus.COMPLETED).toBe(1);
    expect(metrics.noShowRate).toBeCloseTo(0.5);
    expect(metrics.revenueCents).toBe(4000);
    expect(metrics.newPatients).toBe(0);
    expect(metrics.daily.map(({ count }) => count)).toEqual([1, 1, 0]);
    expect(metrics.serviceNames[a.serviceId]).toBe("Checkup");
    expect(metrics.serviceNames[b.serviceId]).toBeUndefined();

    const other = await getClinicAnalytics(b.clinicId, {
      dates,
      timeZone: "UTC",
    });
    expect(other.booked).toBe(1);
    expect(other.newPatients).toBe(1);
  });
});
