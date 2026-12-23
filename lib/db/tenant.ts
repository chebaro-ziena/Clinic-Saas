import "server-only";
import { db } from "@/lib/db/client";
import type { Prisma } from "@/lib/generated/prisma/client";

/**
 * Tenant-scoped data access.
 *
 * Postgres Row Level Security (see the init migration) only shows rows whose
 * `clinicId` matches `app.clinic_id` for the current transaction. Code that
 * forgets a `where: { clinicId }` still cannot read or write another clinic's data.
 * Queries outside `withTenant` / `withSystem` see no tenant rows at all
 * (fail closed).
 */

export type ClinicId = string & { readonly __brand: "ClinicId" };
export type TxClient = Prisma.TransactionClient;

type TransactionOptions = {
  isolationLevel?: Prisma.TransactionIsolationLevel;
  timeout?: number;
};

type TenantContext = {
  clinicId: ClinicId;
  /** Acting user, recorded by the audit-log trigger. */
  userId?: string;
};

export const toClinicId = (id: string): ClinicId => {
  if (!id) throw new Error("clinicId is required");
  return id as ClinicId;
};

/** Filter for soft-deleted tables: spread into every `where`. */
export const notDeleted = { deletedAt: null } as const;

/**
 * Runs `work` in one ACID transaction scoped to a single clinic.
 * Everything inside commits or rolls back together.
 */
export const withTenant = <T>(
  { clinicId, userId }: TenantContext,
  work: (tx: TxClient) => Promise<T>,
  options?: TransactionOptions,
): Promise<T> =>
  db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT
      set_config('app.clinic_id', ${clinicId}, true),
      set_config('app.user_id', ${userId ?? ""}, true)`;
    return work(tx);
  }, options);

/**
 * Trusted cross-tenant work only: slug lookup for the public booking page,
 * onboarding (creating a clinic), listing a user's memberships, Stripe webhooks.
 * Never pass user input straight into a system query without validating it.
 */
export const withSystem = <T>(
  work: (tx: TxClient) => Promise<T>,
  { userId, ...options }: TransactionOptions & { userId?: string } = {},
): Promise<T> =>
  db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT
      set_config('app.bypass_rls', 'on', true),
      set_config('app.user_id', ${userId ?? ""}, true)`;
    return work(tx);
  }, options);

/**
 * Why a person read across tenants. Stored in `AccessLog.purpose`.
 * Platform purposes (overview, search, the clinic summary) see metadata across
 * clinics; clinic purposes read one clinic's data and need a live grant.
 */
export type PlatformAccessPurpose =
  "admin.overview" | "admin.clinic-search" | "admin.clinic-summary";
export type ClinicAccessPurpose = "admin.clinic-view" | "admin.clinic-audit";
export type AdminAccessPurpose = PlatformAccessPurpose | ClinicAccessPurpose;

type AdminAccess = {
  /** The signed-in super-admin (from `requireAdmin`). */
  actorUserId: string;
  purpose: PlatformAccessPurpose;
  /** The clinic whose data is read, when the read targets one clinic. */
  clinicId?: ClinicId;
  /** Small, non-sensitive context such as a search term or page number. */
  detail?: Prisma.InputJsonObject;
};

/**
 * Platform-wide read by a person (the super-admin overview and search). Same
 * scope as `withSystem`, but it first appends an `AccessLog` row (who, why,
 * which clinic) in the same transaction, so no admin read goes unrecorded.
 * Reading one clinic's data needs `withGrantedAccess` instead.
 * Use `withSystem` only for machine paths (webhooks, cron, slug lookups).
 */
export const withAdminAccess = <T>(
  { actorUserId, purpose, clinicId, detail }: AdminAccess,
  work: (tx: TxClient) => Promise<T>,
  options?: TransactionOptions,
): Promise<T> =>
  db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT
      set_config('app.bypass_rls', 'on', true),
      set_config('app.user_id', ${actorUserId}, true)`;
    await tx.accessLog.create({
      data: { actorUserId, purpose, clinicId, detail },
    });
    return work(tx);
  }, options);

/** Thrown when an admin reads a clinic's data without a live access grant. */
export class AccessGrantRequiredError extends Error {
  constructor() {
    super("Open an access grant for this clinic first.");
    this.name = "AccessGrantRequiredError";
  }
}

type GrantedAccess = {
  actorUserId: string;
  purpose: ClinicAccessPurpose;
  clinicId: ClinicId;
  detail?: Prisma.InputJsonObject;
};

/**
 * Break-glass read of one clinic's data by a super-admin. Runs in that
 * clinic's tenant scope (RLS on, no bypass), so it can never see another
 * clinic. In the same transaction it checks that the admin holds a live grant
 * (not expired, not revoked) for the clinic, and logs the read with the grant.
 * Throws `AccessGrantRequiredError` otherwise.
 */
export const withGrantedAccess = <T>(
  { actorUserId, purpose, clinicId, detail }: GrantedAccess,
  work: (tx: TxClient) => Promise<T>,
  options?: TransactionOptions,
): Promise<T> =>
  withTenant(
    { clinicId, userId: actorUserId },
    async (tx) => {
      const grant = await findLiveGrant(tx, actorUserId, clinicId);
      if (!grant) throw new AccessGrantRequiredError();
      await tx.accessLog.create({
        data: { actorUserId, purpose, clinicId, detail, grantId: grant.id },
      });
      return work(tx);
    },
    options,
  );

/** The admin's newest live grant for the clinic, read in the clinic's scope. */
export const findLiveGrant = (
  tx: TxClient,
  adminId: string,
  clinicId: ClinicId,
) =>
  tx.accessGrant.findFirst({
    where: {
      clinicId,
      adminId,
      revokedAt: null,
      expiresAt: { gt: new Date() },
    },
    orderBy: { expiresAt: "desc" },
    select: { id: true, reason: true, expiresAt: true, createdAt: true },
  });
