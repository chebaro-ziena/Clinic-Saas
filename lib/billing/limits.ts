import "server-only";
import { notDeleted, type ClinicId, type TxClient } from "@/lib/db/tenant";
import type { Plan } from "./plans";

export type PlanLimits = Pick<Plan, "name" | "maxDoctors" | "maxMembers">;

/**
 * Serializes limit checks per clinic: two requests adding the last allowed
 * doctor or seat at once can't both pass. Call first in the transaction.
 */
export const lockClinicForLimits = (tx: TxClient, clinicId: ClinicId) =>
  tx.$queryRaw`SELECT "id" FROM "Clinic" WHERE "id" = ${clinicId} FOR UPDATE`;

export const countDoctors = (tx: TxClient, clinicId: ClinicId) =>
  tx.doctor.count({ where: { clinicId, ...notDeleted } });

/** Open (not accepted, revoked or expired) invites, optionally one role only. */
export const countOpenInvites = (
  tx: TxClient,
  clinicId: ClinicId,
  { role, exceptId, now }: { role?: "DOCTOR"; exceptId?: string; now: Date },
) =>
  tx.invitation.count({
    where: {
      clinicId,
      acceptedAt: null,
      revokedAt: null,
      expiresAt: { gt: now },
      ...(role ? { role } : {}),
      ...(exceptId ? { id: { not: exceptId } } : {}),
    },
  });

export const countMembers = (tx: TxClient, clinicId: ClinicId) =>
  tx.membership.count({ where: { clinicId, ...notDeleted } });

export const doctorLimitMessage = ({ name, maxDoctors }: PlanLimits) =>
  `The ${name} plan includes ${maxDoctors} doctor${maxDoctors === 1 ? "" : "s"}. Upgrade on the Billing page to add more.`;

export const seatLimitMessage = ({ name, maxMembers }: PlanLimits) =>
  `The ${name} plan includes ${maxMembers} team members (pending invites count). Upgrade on the Billing page to add more.`;
