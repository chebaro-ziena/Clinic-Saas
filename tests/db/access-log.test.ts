import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { getClinicForAdmin, openAccessGrant } from "@/features/admin/service";
import { listAuditLogAsAdmin } from "@/features/audit/service";
import { db } from "@/lib/db/client";
import { withAdminAccess, withSystem, withTenant } from "@/lib/db/tenant";
import { createClinicFixture, unique, type Fixture } from "./helpers";

let adminId: string;
let clinicA: Fixture;
let clinicB: Fixture;

const accessRowsFor = (clinicId: string) =>
  withSystem((tx) =>
    tx.accessLog.findMany({
      where: { clinicId },
      orderBy: { id: "asc" },
    }),
  );

beforeAll(async () => {
  const admin = await db.user.create({
    data: { email: `${unique("admin")}@x.io`, role: "ADMIN" },
  });
  adminId = admin.id;
  clinicA = await createClinicFixture();
  clinicB = await createClinicFixture();
});

describe("access log for cross-tenant reads", () => {
  it("records who read which clinic and why, before returning data", async () => {
    const detail = await getClinicForAdmin(adminId, clinicA.clinicId);
    expect(detail?.id).toBe(clinicA.clinicId);
    const grant = await openAccessGrant(adminId, {
      clinicId: clinicA.clinicId,
      reason: "Test: checking the access log",
      minutes: 15,
    });
    await listAuditLogAsAdmin(adminId, clinicA.clinicId, 2);

    const rows = await accessRowsFor(clinicA.clinicId);
    expect(
      rows.map(({ actorUserId, purpose, detail, grantId }) => ({
        actorUserId,
        purpose,
        detail,
        grantId,
      })),
    ).toEqual([
      {
        actorUserId: adminId,
        purpose: "admin.clinic-summary",
        detail: null,
        grantId: null,
      },
      {
        actorUserId: adminId,
        purpose: "admin.clinic-audit",
        detail: { page: 2 },
        grantId: grant.id,
      },
    ]);
  });

  it("lets a clinic see only the access to its own data", async () => {
    await getClinicForAdmin(adminId, clinicB.clinicId);
    const seenByA = await withTenant({ clinicId: clinicA.clinicId }, (tx) =>
      tx.accessLog.findMany(),
    );
    expect(seenByA.length).toBeGreaterThan(0);
    expect(seenByA.every((row) => row.clinicId === clinicA.clinicId)).toBe(
      true,
    );
  });

  it("writes no entry when the read itself fails", async () => {
    const before = (await accessRowsFor(clinicB.clinicId)).length;
    await expect(
      withAdminAccess(
        {
          actorUserId: adminId,
          purpose: "admin.clinic-summary",
          clinicId: clinicB.clinicId,
        },
        async () => {
          throw new Error("boom");
        },
      ),
    ).rejects.toThrow("boom");
    expect(await accessRowsFor(clinicB.clinicId)).toHaveLength(before);
  });

  it("refuses an entry in someone else's name", async () => {
    await expect(
      withSystem(
        (tx) =>
          tx.accessLog.create({
            data: { actorUserId: "someone-else", purpose: "admin.overview" },
          }),
        { userId: adminId },
      ),
    ).rejects.toThrow();
  });

  it("is append-only: the app cannot change or delete entries", async () => {
    const [row] = await accessRowsFor(clinicA.clinicId);
    if (!row) throw new Error("expected an access log row");
    await expect(
      withSystem((tx) =>
        tx.accessLog.update({
          where: { id: row.id },
          data: { purpose: "admin.overview" },
        }),
      ),
    ).rejects.toThrow();
    await expect(
      withSystem((tx) => tx.accessLog.delete({ where: { id: row.id } })),
    ).rejects.toThrow();
    await expect(
      withSystem((tx) => tx.$executeRaw`TRUNCATE "AccessLog"`),
    ).rejects.toThrow();
  });
});

describe("database roles", () => {
  it("connects the app as a role that cannot bypass RLS", async () => {
    const [role] = await db.$queryRaw<
      { rolsuper: boolean; rolbypassrls: boolean }[]
    >`SELECT rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user`;
    expect(role).toEqual({ rolsuper: false, rolbypassrls: false });
  });
});

describe("admin code paths", () => {
  it.each(["features/admin/service.ts", "features/audit/service.ts"])(
    "%s reads across tenants only through the logged helpers",
    (path) => {
      expect(readFileSync(path, "utf8")).not.toMatch(/withSystem/);
    },
  );
});
