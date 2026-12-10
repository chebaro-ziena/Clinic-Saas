import { beforeAll, describe, expect, it } from "vitest";
import { notDeleted, withTenant } from "@/lib/db/tenant";
import { createClinicFixture, unique, type Fixture } from "./helpers";

let clinic: Fixture;

beforeAll(async () => {
  clinic = await createClinicFixture();
});

describe("soft deletes", () => {
  it("forbids hard deletes on soft-delete tables for the app role", async () => {
    await expect(
      withTenant({ clinicId: clinic.clinicId }, (tx) =>
        tx.patient.delete({ where: { id: clinic.patientId } }),
      ),
    ).rejects.toThrow(/permission denied/i);
  });

  it("hides soft-deleted rows with notDeleted and allows reusing the email", async () => {
    const email = `${unique("dup")}@x.io`;
    await withTenant({ clinicId: clinic.clinicId }, async (tx) => {
      const first = await tx.patient.create({
        data: { clinicId: clinic.clinicId, name: "A", email },
      });
      await tx.patient.update({
        where: { id: first.id },
        data: { deletedAt: new Date() },
      });
      await tx.patient.create({
        data: { clinicId: clinic.clinicId, name: "B", email },
      });
    });
    const active = await withTenant({ clinicId: clinic.clinicId }, (tx) =>
      tx.patient.findMany({ where: { email, ...notDeleted } }),
    );
    expect(active.map((patient) => patient.name)).toEqual(["B"]);
  });

  it("enforces case-insensitive unique email among active patients", async () => {
    const email = `${unique("case")}@x.io`;
    await expect(
      withTenant({ clinicId: clinic.clinicId }, async (tx) => {
        await tx.patient.create({
          data: { clinicId: clinic.clinicId, name: "A", email },
        });
        await tx.patient.create({
          data: {
            clinicId: clinic.clinicId,
            name: "B",
            email: email.toUpperCase(),
          },
        });
      }),
    ).rejects.toThrow();
  });
});

describe("audit log", () => {
  it("records inserts, updates and soft deletes with the acting user", async () => {
    const userId = unique("user");
    const service = await withTenant(
      { clinicId: clinic.clinicId, userId },
      async (tx) => {
        const created = await tx.service.create({
          data: {
            clinicId: clinic.clinicId,
            name: "Audit me",
            durationMinutes: 20,
          },
        });
        await tx.service.update({
          where: { id: created.id },
          data: { name: "Renamed" },
        });
        await tx.service.update({
          where: { id: created.id },
          data: { deletedAt: new Date() },
        });
        return created;
      },
    );

    const logs = await withTenant({ clinicId: clinic.clinicId }, (tx) =>
      tx.auditLog.findMany({
        where: { recordId: service.id },
        orderBy: { id: "asc" },
      }),
    );
    expect(logs.map((log) => log.action)).toEqual([
      "INSERT",
      "UPDATE",
      "SOFT_DELETE",
    ]);
    expect(logs.every((log) => log.actorUserId === userId)).toBe(true);
    expect(logs.every((log) => log.clinicId === clinic.clinicId)).toBe(true);
  });

  it("is append-only for the app role", async () => {
    await expect(
      withTenant({ clinicId: clinic.clinicId }, (tx) =>
        tx.auditLog.deleteMany({}),
      ),
    ).rejects.toThrow(/permission denied/i);
  });

  it("does not leak another clinic's audit entries", async () => {
    const other = await createClinicFixture();
    const leaked = await withTenant({ clinicId: clinic.clinicId }, (tx) =>
      tx.auditLog.findMany({ where: { clinicId: other.clinicId } }),
    );
    expect(leaked).toEqual([]);
  });
});
