import "server-only";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";
import { auth } from "@/lib/auth";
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

export type ClinicMember = {
  userId: string;
  clinicId: ClinicId;
  role: MembershipRole;
  clinic: { id: string; name: string; slug: string; timezone: string };
};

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

/** The user's active clinic membership (first one; clinic switching comes in Phase 6). */
export const getActiveMembership = cache(
  async (userId: string): Promise<ClinicMember | null> => {
    const membership = await withSystem((tx) =>
      tx.membership.findFirst({
        where: { userId, ...notDeleted, clinic: notDeleted },
        orderBy: { createdAt: "asc" },
        select: {
          role: true,
          clinic: {
            select: { id: true, name: true, slug: true, timezone: true },
          },
        },
      }),
    );
    if (!membership) return null;
    return {
      userId,
      clinicId: toClinicId(membership.clinic.id),
      role: membership.role,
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
