import { beforeAll, describe, expect, it } from "vitest";
import { db } from "@/lib/db/client";
import { withTenant } from "@/lib/db/tenant";
import { createClinicFixture, type Fixture } from "./helpers";

let clinicA: Fixture;
let clinicB: Fixture;

beforeAll(async () => {
  clinicA = await createClinicFixture();
  clinicB = await createClinicFixture();
});

describe("Row Level Security", () => {
  it("only returns the current clinic's rows, even without a where clause", async () => {
    const doctors = await withTenant({ clinicId: clinicA.clinicId }, (tx) =>
      tx.doctor.findMany(),
    );
    expect(doctors.map((doctor) => doctor.id)).toEqual([clinicA.doctorId]);
  });

  it("cannot read another clinic's row by id", async () => {
    const doctor = await withTenant({ clinicId: clinicA.clinicId }, (tx) =>
      tx.doctor.findUnique({ where: { id: clinicB.doctorId } }),
    );
    expect(doctor).toBeNull();
  });

  it("cannot write rows for another clinic", async () => {
    await expect(
      withTenant({ clinicId: clinicA.clinicId }, (tx) =>
        tx.service.create({
          data: { clinicId: clinicB.clinicId, name: "x", durationMinutes: 15 },
        }),
      ),
    ).rejects.toThrow();
  });

  it("cannot update another clinic's rows", async () => {
    const result = await withTenant({ clinicId: clinicA.clinicId }, (tx) =>
      tx.service.updateMany({
        where: { id: clinicB.serviceId },
        data: { name: "hacked" },
      }),
    );
    expect(result.count).toBe(0);
  });

  it("fails closed: no tenant context means no tenant rows", async () => {
    const [clinics, doctors] = await Promise.all([
      db.clinic.findMany(),
      db.doctor.findMany(),
    ]);
    expect(clinics).toEqual([]);
    expect(doctors).toEqual([]);
  });
});
