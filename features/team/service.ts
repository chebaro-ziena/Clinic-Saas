import "server-only";
import { createHash, randomBytes } from "node:crypto";
import {
  countDoctors,
  countMembers,
  countOpenInvites,
  lockClinicForLimits,
  type PlanLimits,
} from "@/lib/billing/limits";
import { db } from "@/lib/db/client";
import {
  notDeleted,
  toClinicId,
  withSystem,
  withTenant,
  type ClinicId,
  type TxClient,
} from "@/lib/db/tenant";
import type { MembershipRole } from "@/lib/generated/prisma/enums";
import type { InviteInput } from "./schemas";

type TenantActor = { clinicId: ClinicId; userId: string };

export const INVITE_TTL_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Only the hash is stored; the raw token exists only in the emailed link. */
export const hashInviteToken = (token: string) =>
  createHash("sha256").update(token).digest("hex");

const newToken = () => randomBytes(32).toString("base64url");

const openInvite = { acceptedAt: null, revokedAt: null } as const;

// ---------- Team listing ----------

export type TeamMember = {
  membershipId: string;
  userId: string;
  role: MembershipRole;
  name: string | null;
  email: string;
  joinedAt: Date;
  doctorId: string | null;
};

export const listTeam = async (clinicId: ClinicId): Promise<TeamMember[]> => {
  const { memberships, doctors } = await withTenant(
    { clinicId },
    async (tx) => {
      const memberships = await tx.membership.findMany({
        where: { clinicId, ...notDeleted },
        orderBy: { createdAt: "asc" },
        select: { id: true, userId: true, role: true, createdAt: true },
      });
      const doctors = await tx.doctor.findMany({
        where: {
          clinicId,
          userId: { in: memberships.map((member) => member.userId) },
          ...notDeleted,
        },
        select: { id: true, userId: true },
      });
      return { memberships, doctors };
    },
  );
  // User is an Auth.js table (not tenant-scoped).
  const users = await db.user.findMany({
    where: { id: { in: memberships.map((member) => member.userId) } },
    select: { id: true, name: true, email: true },
  });
  const userById = new Map(users.map((user) => [user.id, user]));
  const doctorByUser = new Map(
    doctors.map((doctor) => [doctor.userId, doctor.id]),
  );
  return memberships.flatMap((membership) => {
    const user = userById.get(membership.userId);
    if (!user) return [];
    return [
      {
        membershipId: membership.id,
        userId: membership.userId,
        role: membership.role,
        name: user.name,
        email: user.email,
        joinedAt: membership.createdAt,
        doctorId: doctorByUser.get(membership.userId) ?? null,
      },
    ];
  });
};

export const listOpenInvitations = (clinicId: ClinicId) =>
  withTenant({ clinicId }, (tx) =>
    tx.invitation.findMany({
      where: { clinicId, ...openInvite },
      orderBy: { createdAt: "desc" },
      select: { id: true, email: true, role: true, expiresAt: true },
    }),
  );

// ---------- Invitations ----------

export type CreateInvitationResult =
  | { ok: true; token: string; invitationId: string; expiresAt: Date }
  | { ok: false; reason: "already_member" | "seat_limit" | "doctor_limit" };

type Limits = Pick<PlanLimits, "maxDoctors" | "maxMembers">;

/**
 * Creates an invite, or refreshes the open one for the same email (new token
 * and expiry, so old links stop working). Refuses people already on the team.
 * Plan limits: members plus pending invites must fit `maxMembers`, and doctor
 * invites plus doctor profiles must fit `maxDoctors` (seats are reserved at
 * invite time, so accepting never fails on limits).
 */
export const createInvitation = async (
  { clinicId, userId }: TenantActor,
  { email, role }: InviteInput,
  limits: Limits,
  now = new Date(),
): Promise<CreateInvitationResult> => {
  const existingUser = await db.user.findFirst({
    where: { email: { equals: email, mode: "insensitive" } },
    select: { id: true },
  });
  const token = newToken();
  const tokenHash = hashInviteToken(token);
  const expiresAt = new Date(now.getTime() + INVITE_TTL_DAYS * DAY_MS);

  return withTenant({ clinicId, userId }, async (tx) => {
    await lockClinicForLimits(tx, clinicId);
    if (existingUser) {
      const member = await tx.membership.findFirst({
        where: { clinicId, userId: existingUser.id, ...notDeleted },
        select: { id: true },
      });
      if (member) return { ok: false, reason: "already_member" };
    }
    const open = await tx.invitation.findFirst({
      where: { clinicId, email, ...openInvite },
      select: { id: true },
    });
    const pending = { exceptId: open?.id, now };
    const seats =
      (await countMembers(tx, clinicId)) +
      (await countOpenInvites(tx, clinicId, pending));
    if (seats >= limits.maxMembers) return { ok: false, reason: "seat_limit" };
    if (role === "DOCTOR") {
      const doctors =
        (await countDoctors(tx, clinicId)) +
        (await countOpenInvites(tx, clinicId, { ...pending, role: "DOCTOR" }));
      if (doctors >= limits.maxDoctors) {
        return { ok: false, reason: "doctor_limit" };
      }
    }
    const data = { role, tokenHash, expiresAt, invitedById: userId };
    const invitation = open
      ? await tx.invitation.update({
          where: { id: open.id },
          data,
          select: { id: true },
        })
      : await tx.invitation.create({
          data: { clinicId, email, createdAt: now, ...data },
          select: { id: true },
        });
    return { ok: true, token, invitationId: invitation.id, expiresAt };
  });
};

/** Refreshes an open invite (new link, new expiry) and returns its details. */
export const refreshInvitation = async (
  actor: TenantActor,
  invitationId: string,
  limits: Limits,
  now = new Date(),
) => {
  const invitation = await withTenant({ clinicId: actor.clinicId }, (tx) =>
    tx.invitation.findFirst({
      where: { id: invitationId, clinicId: actor.clinicId, ...openInvite },
      select: { email: true, role: true },
    }),
  );
  if (!invitation) return null;
  const { email, role } = invitation;
  if (role === "OWNER") return null;
  const result = await createInvitation(actor, { email, role }, limits, now);
  return result.ok ? { ...result, email, role } : null;
};

export const revokeInvitation = async (
  { clinicId, userId }: TenantActor,
  invitationId: string,
  now = new Date(),
) => {
  const { count } = await withTenant({ clinicId, userId }, (tx) =>
    tx.invitation.updateMany({
      where: { id: invitationId, clinicId, ...openInvite },
      data: { revokedAt: now },
    }),
  );
  return count === 1;
};

export type InvitationStatus =
  "valid" | "expired" | "accepted" | "revoked" | "not_found";

export type InvitationPreview = {
  status: InvitationStatus;
  clinicName?: string;
  email?: string;
  role?: MembershipRole;
};

const statusOf = (
  invitation: {
    acceptedAt: Date | null;
    revokedAt: Date | null;
    expiresAt: Date;
  },
  now: Date,
): InvitationStatus => {
  if (invitation.revokedAt) return "revoked";
  if (invitation.acceptedAt) return "accepted";
  if (invitation.expiresAt <= now) return "expired";
  return "valid";
};

/** Public preview for the /invite page. Cross-tenant by token, so system scope. */
export const getInvitationPreview = (
  token: string,
  now = new Date(),
): Promise<InvitationPreview> =>
  withSystem(async (tx) => {
    const invitation = await tx.invitation.findUnique({
      where: { tokenHash: hashInviteToken(token) },
      select: {
        clinicId: true,
        email: true,
        role: true,
        acceptedAt: true,
        revokedAt: true,
        expiresAt: true,
      },
    });
    if (!invitation) return { status: "not_found" };
    const clinic = await tx.clinic.findFirst({
      where: { id: invitation.clinicId, ...notDeleted },
      select: { name: true },
    });
    if (!clinic) return { status: "not_found" };
    return {
      status: statusOf(invitation, now),
      clinicName: clinic.name,
      email: invitation.email,
      role: invitation.role,
    };
  });

/** Creates the doctor profile a DOCTOR member works under, if missing. No hours yet. */
const ensureDoctorProfile = async (
  tx: TxClient,
  clinicId: string,
  user: { id: string; name: string | null; email: string },
) => {
  const existing = await tx.doctor.findFirst({
    where: { clinicId, userId: user.id, ...notDeleted },
    select: { id: true },
  });
  if (existing) return existing.id;
  const doctor = await tx.doctor.create({
    data: {
      clinicId,
      userId: user.id,
      name: user.name ?? user.email.split("@")[0] ?? "Doctor",
    },
    select: { id: true },
  });
  return doctor.id;
};

export type AcceptResult =
  | { ok: true; clinicId: ClinicId }
  | { ok: false; reason: Exclude<InvitationStatus, "valid"> | "wrong_account" };

/**
 * Accepts an invite for the signed-in user, whose email must match the invite.
 * Claiming the invite (conditional update) makes this safe against double
 * clicks: only one request creates the membership.
 */
export const acceptInvitation = (
  user: { id: string; email: string; name: string | null },
  token: string,
  now = new Date(),
): Promise<AcceptResult> =>
  withSystem(
    async (tx) => {
      const invitation = await tx.invitation.findUnique({
        where: { tokenHash: hashInviteToken(token) },
        select: {
          id: true,
          clinicId: true,
          email: true,
          role: true,
          acceptedAt: true,
          acceptedById: true,
          revokedAt: true,
          expiresAt: true,
        },
      });
      if (!invitation) return { ok: false, reason: "not_found" };
      const clinicId = toClinicId(invitation.clinicId);
      const clinic = await tx.clinic.findFirst({
        where: { id: clinicId, ...notDeleted },
        select: { id: true },
      });
      if (!clinic) return { ok: false, reason: "not_found" };

      const status = statusOf(invitation, now);
      if (status === "accepted" && invitation.acceptedById === user.id) {
        return { ok: true, clinicId };
      }
      if (status !== "valid") return { ok: false, reason: status };
      if (invitation.email !== user.email.toLowerCase()) {
        return { ok: false, reason: "wrong_account" };
      }

      const claimed = await tx.invitation.updateMany({
        where: { id: invitation.id, ...openInvite, expiresAt: { gt: now } },
        data: { acceptedAt: now, acceptedById: user.id },
      });
      if (claimed.count === 0) {
        // Lost a race (e.g. a double click). The update waited for the winner
        // to commit, so this read sees who claimed it.
        const winner = await tx.invitation.findUnique({
          where: { id: invitation.id },
          select: { acceptedById: true },
        });
        return winner?.acceptedById === user.id
          ? { ok: true, clinicId }
          : { ok: false, reason: "accepted" };
      }

      const existing = await tx.membership.findFirst({
        where: { clinicId, userId: user.id, ...notDeleted },
        select: { id: true },
      });
      if (!existing) {
        await tx.membership.create({
          data: { clinicId, userId: user.id, role: invitation.role },
        });
      }
      if (invitation.role === "DOCTOR") {
        await ensureDoctorProfile(tx, clinicId, user);
      }
      // Global role: a first-time user stops being a "patient".
      await tx.user.updateMany({
        where: { id: user.id, role: "PATIENT" },
        data: { role: invitation.role === "DOCTOR" ? "DOCTOR" : "STAFF" },
      });
      return { ok: true, clinicId };
    },
    { userId: user.id },
  );

// ---------- Roles and removal ----------

export type MemberChangeResult =
  | { ok: true }
  | { ok: false; reason: "not_found" | "last_owner" | "doctor_limit" };

/**
 * Counts the other owners while holding row locks on all owner memberships,
 * so two owners demoting or removing each other at once can't both succeed
 * and leave the clinic without an owner.
 */
const countOtherOwners = async (
  tx: TxClient,
  clinicId: ClinicId,
  membershipId: string,
) => {
  await tx.$queryRaw`
    SELECT "id" FROM "Membership"
    WHERE "clinicId" = ${clinicId} AND "role" = 'OWNER' AND "deletedAt" IS NULL
    FOR UPDATE`;
  return tx.membership.count({
    where: {
      clinicId,
      role: "OWNER",
      id: { not: membershipId },
      ...notDeleted,
    },
  });
};

/**
 * Changes a member's role. A clinic always keeps at least one owner. Becoming a
 * DOCTOR creates their doctor profile (without hours) if they have none, within
 * the plan's doctor limit.
 */
export const changeMemberRole = (
  { clinicId, userId }: TenantActor,
  membershipId: string,
  role: MembershipRole,
  limits: Pick<PlanLimits, "maxDoctors">,
): Promise<MemberChangeResult> =>
  withTenant({ clinicId, userId }, async (tx) => {
    await lockClinicForLimits(tx, clinicId);
    const membership = await tx.membership.findFirst({
      where: { id: membershipId, clinicId, ...notDeleted },
      select: { id: true, role: true, userId: true },
    });
    if (!membership) return { ok: false, reason: "not_found" };
    if (membership.role === role) return { ok: true };
    if (
      membership.role === "OWNER" &&
      (await countOtherOwners(tx, clinicId, membershipId)) === 0
    ) {
      return { ok: false, reason: "last_owner" };
    }
    if (role === "DOCTOR") {
      const hasProfile = await tx.doctor.findFirst({
        where: { clinicId, userId: membership.userId, ...notDeleted },
        select: { id: true },
      });
      if (
        !hasProfile &&
        (await countDoctors(tx, clinicId)) >= limits.maxDoctors
      ) {
        return { ok: false, reason: "doctor_limit" };
      }
    }
    await tx.membership.update({
      where: { id: membershipId },
      data: { role },
    });
    if (role === "DOCTOR") {
      const user = await tx.user.findUniqueOrThrow({
        where: { id: membership.userId },
        select: { id: true, name: true, email: true },
      });
      await ensureDoctorProfile(tx, clinicId, user);
    }
    return { ok: true };
  });

/**
 * Removes a member (soft delete). Their doctor profile stays, so past and
 * upcoming appointments keep their doctor, but it is unlinked from the account.
 * A clinic always keeps at least one owner.
 */
export const removeMember = (
  { clinicId, userId }: TenantActor,
  membershipId: string,
  now = new Date(),
): Promise<MemberChangeResult> =>
  withTenant({ clinicId, userId }, async (tx) => {
    const membership = await tx.membership.findFirst({
      where: { id: membershipId, clinicId, ...notDeleted },
      select: { id: true, role: true, userId: true },
    });
    if (!membership) return { ok: false, reason: "not_found" };
    if (
      membership.role === "OWNER" &&
      (await countOtherOwners(tx, clinicId, membershipId)) === 0
    ) {
      return { ok: false, reason: "last_owner" };
    }
    await tx.membership.update({
      where: { id: membershipId },
      data: { deletedAt: now },
    });
    await tx.doctor.updateMany({
      where: { clinicId, userId: membership.userId, ...notDeleted },
      data: { userId: null },
    });
    return { ok: true };
  });
