import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";
import { auth } from "@/lib/auth";
import { can, type Actor, type Permission } from "@/lib/auth/permissions";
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

export type ClinicMember = Actor & {
  userId: string;
  clinicId: ClinicId;
  role: MembershipRole;
  clinic: ClinicSummary;
};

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
  async (userId: string): Promise<ClinicMember | null> => {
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
 * Sends users without a clinic to onboarding, and users without one of
 * `allowedRoles` back to the dashboard.
 */
export const requireClinicMember = async (
  allowedRoles?: readonly MembershipRole[],
): Promise<ClinicMember> => {
  const user = await requireUser();
  const member = await getActiveMembership(user.id);
  if (!member) redirect("/dashboard/onboarding");
  if (allowedRoles && !allowedRoles.includes(member.role))
    redirect("/dashboard");
  return member;
};

/** Like `requireClinicMember`, but checks a permission from `lib/auth/permissions.ts`. */
export const requirePermission = async (
  permission: Permission,
): Promise<ClinicMember> => {
  const member = await requireClinicMember();
  if (!can(member.role, permission)) redirect("/dashboard");
  return member;
};
