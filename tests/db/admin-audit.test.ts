import { beforeAll, describe, expect, it } from "vitest";
import {
  getClinicForAdmin,
  openAccessGrant,
  getPlatformStats,
  listClinicsForAdmin,
} from "@/features/admin/service";
import {
  listAuditLogAsAdmin,
  listClinicAuditLog,
} from "@/features/audit/service";
import { db } from "@/lib/db/client";
import { withSystem, withTenant } from "@/lib/db/tenant";
import { createClinicFixture, unique } from "./helpers";

let adminId: string;

beforeAll(async () => {
  const admin = await db.user.create({
    data: { email: `${unique("admin")}@x.io`, role: "ADMIN" },
  });
  adminId = admin.id;
});

describe("clinic audit log viewer", () => {
  it("shows a clinic's own changes with the acting user, newest first", async () => {
    const fixture = await createClinicFixture();
    const user = await db.user.create({
      data: { email: `${unique("owner")}@x.io`, name: "Owner" },
    });
    await withTenant({ clinicId: fixture.clinicId, userId: user.id }, (tx) =>
      tx.service.update({
        where: { id: fixture.serviceId },
        data: { name: "Renamed" },
      }),
    );

    const { items, total } = await listClinicAuditLog(fixture.clinicId);
    expect(total).toBeGreaterThanOrEqual(5);
    const latest = items[0];
    expect(latest?.action).toBe("UPDATE");
    expect(latest?.tableName).toBe("Service");
    expect(latest?.actor?.id).toBe(user.id);
    expect(items.every((item) => item.recordId)).toBe(true);
  });

  it("never shows another clinic's entries", async () => {
    const a = await createClinicFixture();
    const b = await createClinicFixture();
    const { items } = await listClinicAuditLog(a.clinicId);
    const ids = new Set(items.map((item) => item.recordId));
    expect(ids.has(b.serviceId)).toBe(false);
    expect(ids.has(a.serviceId)).toBe(true);

    await openAccessGrant(adminId, {
      clinicId: b.clinicId,
      reason: "Test: reading the audit log",
      minutes: 15,
    });
    const asAdmin = await listAuditLogAsAdmin(adminId, b.clinicId);
    expect(asAdmin.items.map((item) => item.recordId)).toContain(b.serviceId);
    expect(asAdmin.items.map((item) => item.recordId)).not.toContain(
      a.serviceId,
    );
  });
});

describe("super-admin reads", () => {
  it("finds a clinic with its usage and billing state", async () => {
    const fixture = await createClinicFixture();
    const slug = await withSystem(async (tx) => {
      await tx.appointment.create({
        data: {
          clinicId: fixture.clinicId,
          doctorId: fixture.doctorId,
          serviceId: fixture.serviceId,
          patientId: fixture.patientId,
          startsAt: new Date(Date.now() - 2 * 24 * 3600_000),
          endsAt: new Date(Date.now() - 2 * 24 * 3600_000 + 30 * 60_000),
          status: "COMPLETED",
        },
      });
      const clinic = await tx.clinic.findUniqueOrThrow({
        where: { id: fixture.clinicId },
      });
      return clinic.slug;
    });

    const { items, total } = await listClinicsForAdmin(adminId, {
      query: slug,
    });
    expect(total).toBe(1);
    expect(items[0]?.usage).toEqual({
      doctors: 1,
      members: 0,
      patients: 1,
      recentAppointments: 1,
    });
    expect(items[0]?.access.state).toBe("trial");

    const detail = await getClinicForAdmin(adminId, fixture.clinicId);
    expect(detail?.slug).toBe(slug);
    expect(
      await getClinicForAdmin(adminId, "cnotaclinicid000000000000"),
    ).toBeNull();
  });

  it("counts clinics across tenants", async () => {
    await createClinicFixture();
    const stats = await getPlatformStats(adminId);
    expect(stats.clinics).toBeGreaterThanOrEqual(1);
    expect(stats.activeClinics).toBeLessThanOrEqual(stats.clinics);
  });
});
