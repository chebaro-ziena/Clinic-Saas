import "server-only";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db/client";
import { can, type Actor, type Permission } from "@/lib/auth/permissions";
import type { BillingAccess } from "@/lib/billing/access";
import { getBillingAccess } from "@/lib/billing/service";
import {
  notDeleted,
  toClinicId,
  withSystem,
  type ClinicId,
} from "@/lib/db/tenant";
import type { MembershipRole } from "@/lib/generated/prisma/client";

export type SessionUser = {
  id: string;
  email: string | null;
  name: string | null;
};

export type ClinicSummary = {
  id: string;
  name: string;
  slug: string;
  timezone: string;
};

export type ActiveMembership = Actor & {
  userId: string;
  clinicId: ClinicId;
  role: MembershipRole;
  clinic: ClinicSummary;
};

/** A member that passed the guards, with the clinic's billing access. */
export type ClinicMember = ActiveMembership & { billing: BillingAccess };

export type GuardOptions = {
  /**
   * Let members of a clinic without an active subscription or trial through.
   * Only for the billing page and its actions; everything else is gated.
   */
  allowInactive?: boolean;
};

export const BILLING_PATH = "/dashboard/billing";

/** Cookie holding the clinic the user last switched to (see `switchClinicAction`). */
export const ACTIVE_CLINIC_COOKIE = "active_clinic";

export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  // Auth.js generates random values before reading cookies; mark this as
  // request-time work so Cache Components never tries to prerender it.
  await connection();
  const session = await auth();
  const user = session?.user;
  if (!user?.id) return null;
  return { id: user.id, email: user.email ?? null, name: user.name ?? null };
});

export const requireUser = async (): Promise<SessionUser> => {
  const user = await getSessionUser();
  if (!user) redirect("/sign-in");
  return user;
};

/** Every clinic the user belongs to, oldest membership first. */
export const listMemberships = cache(async (userId: string) =>
  withSystem(async (tx) => {
    const memberships = await tx.membership.findMany({
      where: { userId, ...notDeleted },
      orderBy: { createdAt: "asc" },
      select: { role: true, clinicId: true },
    });
    const clinics = await tx.clinic.findMany({
      where: {
        id: { in: memberships.map((membership) => membership.clinicId) },
        ...notDeleted,
      },
      select: { id: true, name: true, slug: true, timezone: true },
    });
    const clinicById = new Map(clinics.map((clinic) => [clinic.id, clinic]));
    return memberships.flatMap((membership) => {
      const clinic = clinicById.get(membership.clinicId);
      return clinic ? [{ role: membership.role, clinic }] : [];
    });
  }),
);

/**
 * The user's active clinic membership: the one chosen in the clinic switcher
 * (cookie), else the oldest. The cookie is only a preference; it is matched
 * against the user's real memberships, so it can't grant access.
 */
export const getActiveMembership = cache(
  async (userId: string): Promise<ActiveMembership | null> => {
    const memberships = await listMemberships(userId);
    const preferred = (await cookies()).get(ACTIVE_CLINIC_COOKIE)?.value;
    const membership =
      memberships.find((item) => item.clinic.id === preferred) ??
      memberships[0];
    if (!membership) return null;

    const clinicId = toClinicId(membership.clinic.id);
    const doctor = await withSystem((tx) =>
      tx.doctor.findFirst({
        where: { clinicId, userId, ...notDeleted },
        select: { id: true },
      }),
    );
    return {
      userId,
      clinicId,
      role: membership.role,
      doctorId: doctor?.id ?? null,
      clinic: membership.clinic,
    };
  },
);

/**
 * Requires a signed-in user with an active clinic membership.
 * Sends users without a clinic to onboarding. When the clinic has no active
 * subscription or trial, sends everyone to the billing page (rule 6), unless
 * `allowInactive` is set.
 */
export const requireClinicMember = async ({
  allowInactive = false,
}: GuardOptions = {}): Promise<ClinicMember> => {
  const user = await requireUser();
  const member = await getActiveMembership(user.id);
  if (!member) redirect("/dashboard/onboarding");
  const billing = await getBillingAccess(member.clinicId);
  if (!billing.active && !allowInactive) redirect(BILLING_PATH);
  return { ...member, billing };
};

/** Like `requireClinicMember`, but checks a permission from `lib/auth/permissions.ts`. */
export const requirePermission = async (
  permission: Permission,
  options?: GuardOptions,
): Promise<ClinicMember> => {
  const member = await requireClinicMember(options);
  if (!can(member.role, permission)) redirect("/dashboard");
  return member;
};

/**
 * Requires a platform super-admin (`User.role = ADMIN`). Everyone else gets a
 * 404, so the admin area doesn't reveal that it exists. The role is read from
 * the Auth.js `User` table on every request, never from the session cookie.
 */
export const requireAdmin = cache(async (): Promise<SessionUser> => {
  const user = await requireUser();
  const record = await db.user.findUnique({
    where: { id: user.id },
    select: { role: true },
  });
  if (record?.role !== "ADMIN") notFound();
  return user;
});
