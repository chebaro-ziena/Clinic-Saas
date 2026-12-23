import { beforeAll, describe, expect, it } from "vitest";
import {
  getClinicTeamForAdmin,
  getLiveGrant,
  openAccessGrant,
  revokeAccessGrant,
} from "@/features/admin/service";
import { listAuditLogAsAdmin } from "@/features/audit/service";
import { db } from "@/lib/db/client";
import {
  AccessGrantRequiredError,
  withGrantedAccess,
  withSystem,
  withTenant,
} from "@/lib/db/tenant";
import { createClinicFixture, unique, type Fixture } from "./helpers";

const REASON = "Ticket #42: owner reports a missing appointment";
const MINUTE_MS = 60_000;

const createAdmin = async () =>
  (
    await db.user.create({
      data: { email: `${unique("admin")}@x.io`, role: "ADMIN" },
    })
  ).id;

let clinicA: Fixture;
let clinicB: Fixture;

beforeAll(async () => {
  clinicA = await createClinicFixture();
  clinicB = await createClinicFixture();
});

describe("break-glass access grants", () => {
  it("refuses a clinic's data without a grant, and logs nothing", async () => {
    const adminId = await createAdmin();
    await expect(
      getClinicTeamForAdmin(adminId, clinicA.clinicId),
    ).rejects.toBeInstanceOf(AccessGrantRequiredError);
    await expect(
      listAuditLogAsAdmin(adminId, clinicA.clinicId),
    ).rejects.toBeInstanceOf(AccessGrantRequiredError);
    const logged = await withSystem((tx) =>
      tx.accessLog.count({ where: { actorUserId: adminId } }),
    );
    expect(logged).toBe(0);
  });

  it("opens one clinic for a short time and logs each read with the grant", async () => {
    const adminId = await createAdmin();
    const grant = await openAccessGrant(adminId, {
      clinicId: clinicA.clinicId,
      reason: REASON,
      minutes: 15,
    });
    expect(grant.expiresAt.getTime() - grant.createdAt.getTime()).toBe(
      15 * MINUTE_MS,
    );

    expect(await getClinicTeamForAdmin(adminId, clinicA.clinicId)).toEqual([]);
    const rows = await withSystem((tx) =>
      tx.accessLog.findMany({ where: { actorUserId: adminId } }),
    );
    expect(rows).toEqual([
      expect.objectContaining({
        purpose: "admin.clinic-view",
        clinicId: clinicA.clinicId,
        grantId: grant.id,
      }),
    ]);
  });

  it("reuses a live grant instead of stacking another", async () => {
    const adminId = await createAdmin();
    const input: Parameters<typeof openAccessGrant>[1] = {
      clinicId: clinicA.clinicId,
      reason: REASON,
      minutes: 15,
    };
    const first = await openAccessGrant(adminId, input);
    const second = await openAccessGrant(adminId, input);
    expect(second.id).toBe(first.id);
  });

  it("opens only the granted clinic, and only for the admin who holds it", async () => {
    const adminId = await createAdmin();
    const otherAdminId = await createAdmin();
    await openAccessGrant(adminId, {
      clinicId: clinicA.clinicId,
      reason: REASON,
      minutes: 15,
    });
    await expect(
      getClinicTeamForAdmin(adminId, clinicB.clinicId),
    ).rejects.toBeInstanceOf(AccessGrantRequiredError);
    await expect(
      getClinicTeamForAdmin(otherAdminId, clinicA.clinicId),
    ).rejects.toBeInstanceOf(AccessGrantRequiredError);
  });

  it("reads in the clinic's tenant scope, so even a grant can't reach another clinic", async () => {
    const adminId = await createAdmin();
    await openAccessGrant(adminId, {
      clinicId: clinicA.clinicId,
      reason: REASON,
      minutes: 15,
    });
    const doctors = await withGrantedAccess(
      {
        actorUserId: adminId,
        purpose: "admin.clinic-view",
        clinicId: clinicA.clinicId,
      },
      (tx) => tx.doctor.findMany(),
    );
    expect(doctors.map((doctor) => doctor.id)).toEqual([clinicA.doctorId]);
  });

  it("stops working once it expires or is ended", async () => {
    const adminId = await createAdmin();
    const past = new Date(Date.now() - 20 * MINUTE_MS);
    await openAccessGrant(
      adminId,
      { clinicId: clinicA.clinicId, reason: REASON, minutes: 15 },
      past,
    );
    expect(await getLiveGrant(adminId, clinicA.clinicId)).toBeNull();
    await expect(
      getClinicTeamForAdmin(adminId, clinicA.clinicId),
    ).rejects.toBeInstanceOf(AccessGrantRequiredError);

    const grant = await openAccessGrant(adminId, {
      clinicId: clinicA.clinicId,
      reason: REASON,
      minutes: 15,
    });
    expect(await revokeAccessGrant(adminId, clinicA.clinicId, grant.id)).toBe(
      true,
    );
    expect(await revokeAccessGrant(adminId, clinicA.clinicId, grant.id)).toBe(
      false,
    );
    await expect(
      getClinicTeamForAdmin(adminId, clinicA.clinicId),
    ).rejects.toBeInstanceOf(AccessGrantRequiredError);
  });

  it("shows the grant to the clinic, in its own audit log", async () => {
    const adminId = await createAdmin();
    const grant = await openAccessGrant(adminId, {
      clinicId: clinicA.clinicId,
      reason: REASON,
      minutes: 15,
    });
    const seen = await withTenant({ clinicId: clinicA.clinicId }, (tx) =>
      Promise.all([
        tx.accessGrant.findUnique({ where: { id: grant.id } }),
        tx.auditLog.findFirst({
          where: { tableName: "AccessGrant", recordId: grant.id },
        }),
      ]),
    );
    expect(seen[0]?.reason).toBe(REASON);
    expect(seen[1]).toMatchObject({ action: "INSERT", actorUserId: adminId });

    const fromB = await withTenant({ clinicId: clinicB.clinicId }, (tx) =>
      tx.accessGrant.findUnique({ where: { id: grant.id } }),
    );
    expect(fromB).toBeNull();
  });
});

describe("grant rules in the database", () => {
  const insertGrant = (
    adminId: string,
    data: { reason?: string; minutes?: number; adminId?: string },
  ) => {
    const now = new Date();
    return withTenant({ clinicId: clinicA.clinicId, userId: adminId }, (tx) =>
      tx.accessGrant.create({
        data: {
          clinicId: clinicA.clinicId,
          adminId: data.adminId ?? adminId,
          reason: data.reason ?? REASON,
          createdAt: now,
          expiresAt: new Date(now.getTime() + (data.minutes ?? 15) * MINUTE_MS),
        },
      }),
    );
  };

  it("caps a grant at one hour and requires a real reason", async () => {
    const adminId = await createAdmin();
    await expect(insertGrant(adminId, { minutes: 61 })).rejects.toThrow();
    await expect(insertGrant(adminId, { minutes: 0 })).rejects.toThrow();
    await expect(
      insertGrant(adminId, { reason: "  because " }),
    ).rejects.toThrow();
    await expect(insertGrant(adminId, { minutes: 60 })).resolves.toBeDefined();
  });

  it("refuses a grant in someone else's name", async () => {
    const adminId = await createAdmin();
    const otherAdminId = await createAdmin();
    await expect(
      insertGrant(adminId, { adminId: otherAdminId }),
    ).rejects.toThrow();
  });

  it("only lets a grant be ended: no extending, no deleting, no reopening", async () => {
    const adminId = await createAdmin();
    const grant = await insertGrant(adminId, {});
    const asAdmin = { clinicId: clinicA.clinicId, userId: adminId };
    await expect(
      withTenant(asAdmin, (tx) =>
        tx.accessGrant.update({
          where: { id: grant.id },
          data: { expiresAt: new Date(Date.now() + 10 * 60 * MINUTE_MS) },
        }),
      ),
    ).rejects.toThrow();
    await expect(
      withTenant(asAdmin, (tx) =>
        tx.accessGrant.delete({ where: { id: grant.id } }),
      ),
    ).rejects.toThrow();
    await withTenant(asAdmin, (tx) =>
      tx.accessGrant.update({
        where: { id: grant.id },
        data: { revokedAt: new Date() },
      }),
    );
    await expect(
      withTenant(asAdmin, (tx) =>
        tx.accessGrant.update({
          where: { id: grant.id },
          data: { revokedAt: null },
        }),
      ),
    ).rejects.toThrow();
  });
});
