"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import {
  errorState,
  successState,
  validationErrorState,
  type ActionState,
} from "@/lib/actions/action-state";
import { appUrl } from "@/lib/app-url";
import {
  ACTIVE_CLINIC_COOKIE,
  listMemberships,
  requirePermission,
  requireUser,
  type ClinicMember,
} from "@/lib/auth/guards";
import { ROLE_LABELS } from "@/lib/auth/permissions";
import { sendEmail } from "@/lib/email/send";
import { TeamInviteEmail } from "@/lib/email/templates/team-invite";
import { inviteSchema, inviteTokenSchema, roleChangeSchema } from "./schemas";
import * as team from "./service";
import { limitsOf } from "@/lib/billing/access";
import {
  doctorLimitMessage,
  seatLimitMessage,
  type PlanLimits,
} from "@/lib/billing/limits";

const TEAM_PATH = "/dashboard/team";
const idSchema = z.cuid();
const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365;

const sendInviteEmail = async (
  member: ClinicMember,
  inviterName: string,
  {
    email,
    role,
    token,
  }: { email: string; role: "DOCTOR" | "STAFF"; token: string },
) => {
  const acceptUrl = `${appUrl()}/invite/${token}`;
  if (!process.env.AUTH_RESEND_KEY) {
    // Local dev without Resend: the link is the only way to accept.
    console.info(`[team] invite link for ${email}: ${acceptUrl}`);
  }
  await sendEmail({
    to: email,
    subject: `${inviterName} invited you to ${member.clinic.name}`,
    react: TeamInviteEmail({
      clinicName: member.clinic.name,
      inviterName,
      roleLabel: ROLE_LABELS[role],
      acceptUrl,
      expiresInDays: team.INVITE_TTL_DAYS,
    }),
  });
};

export const inviteMemberAction = async (
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> => {
  const member = await requirePermission("team.manage");
  const user = await requireUser();
  const parsed = inviteSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validationErrorState(parsed.error, formData);

  const limits = limitsOf(member.billing);
  const result = await team.createInvitation(member, parsed.data, limits);
  if (!result.ok) {
    return errorState(inviteError(result.reason, parsed.data.email, limits), {
      formData,
    });
  }
  try {
    await sendInviteEmail(member, user.name ?? user.email ?? "A colleague", {
      ...parsed.data,
      token: result.token,
    });
  } catch (error) {
    console.error("[team] invite email failed", error);
    revalidatePath(TEAM_PATH);
    return errorState(
      "The invite was saved but the email failed. Use Resend to try again.",
    );
  }
  revalidatePath(TEAM_PATH);
  return successState(`Invitation sent to ${parsed.data.email}.`);
};

export const resendInvitationAction = async (
  invitationId: string,
): Promise<ActionState> => {
  const member = await requirePermission("team.manage");
  const user = await requireUser();
  if (!idSchema.safeParse(invitationId).success) {
    return errorState("This invitation no longer exists.");
  }
  const refreshed = await team.refreshInvitation(
    member,
    invitationId,
    limitsOf(member.billing),
  );
  if (!refreshed) return errorState("This invitation no longer exists.");
  await sendInviteEmail(member, user.name ?? user.email ?? "A colleague", {
    email: refreshed.email,
    role: refreshed.role,
    token: refreshed.token,
  });
  revalidatePath(TEAM_PATH);
  return successState(`Sent a new link to ${refreshed.email}.`);
};

export const revokeInvitationAction = async (
  invitationId: string,
): Promise<ActionState> => {
  const member = await requirePermission("team.manage");
  if (!idSchema.safeParse(invitationId).success) {
    return errorState("This invitation no longer exists.");
  }
  const revoked = await team.revokeInvitation(member, invitationId);
  revalidatePath(TEAM_PATH);
  return revoked
    ? successState("Invitation revoked. Its link no longer works.")
    : errorState("This invitation no longer exists.");
};

const MEMBER_CHANGE_ERRORS = {
  last_owner:
    "A clinic needs at least one owner. Make someone else an owner first.",
  not_found: "This member is no longer on the team.",
} as const;

const memberChangeError = (
  reason: "not_found" | "last_owner" | "doctor_limit",
  limits: PlanLimits,
) =>
  errorState(
    reason === "doctor_limit"
      ? doctorLimitMessage(limits)
      : MEMBER_CHANGE_ERRORS[reason],
  );

const inviteError = (
  reason: "already_member" | "seat_limit" | "doctor_limit",
  email: string,
  limits: PlanLimits,
) => {
  if (reason === "seat_limit") return seatLimitMessage(limits);
  if (reason === "doctor_limit") return doctorLimitMessage(limits);
  return `${email} is already on your team.`;
};

export const changeMemberRoleAction = async (
  membershipId: string,
  role: string,
): Promise<ActionState> => {
  const member = await requirePermission("team.manage");
  const parsed = roleChangeSchema.safeParse({ membershipId, role });
  if (!parsed.success) return errorState("Pick a valid role.");

  const limits = limitsOf(member.billing);
  const result = await team.changeMemberRole(
    member,
    parsed.data.membershipId,
    parsed.data.role,
    limits,
  );
  revalidatePath("/dashboard", "layout");
  return result.ok
    ? successState(
        `Role changed to ${ROLE_LABELS[parsed.data.role].toLowerCase()}.`,
      )
    : memberChangeError(result.reason, limits);
};

export const removeMemberAction = async (
  membershipId: string,
): Promise<ActionState> => {
  const member = await requirePermission("team.manage");
  if (!idSchema.safeParse(membershipId).success) {
    return memberChangeError("not_found", limitsOf(member.billing));
  }
  const result = await team.removeMember(member, membershipId);
  revalidatePath("/dashboard", "layout");
  return result.ok
    ? successState("Removed from the team.")
    : memberChangeError(result.reason, limitsOf(member.billing));
};

const ACCEPT_ERRORS = {
  not_found: "This invitation link is not valid.",
  expired: "This invitation has expired. Ask for a new one.",
  revoked: "This invitation was revoked.",
  accepted: "This invitation was already used.",
  wrong_account:
    "This invitation is for a different email address. Sign in with that address.",
} as const;

export const acceptInvitationAction = async (
  token: string,
): Promise<ActionState> => {
  const user = await requireUser();
  const parsed = inviteTokenSchema.safeParse(token);
  if (!parsed.success) return errorState(ACCEPT_ERRORS.not_found);
  if (!user.email) return errorState(ACCEPT_ERRORS.wrong_account);

  const result = await team.acceptInvitation(
    { id: user.id, email: user.email, name: user.name },
    parsed.data,
  );
  if (!result.ok) return errorState(ACCEPT_ERRORS[result.reason]);

  (await cookies()).set(ACTIVE_CLINIC_COOKIE, result.clinicId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: ONE_YEAR_SECONDS,
  });
  redirect("/dashboard");
};

/** Clinic switcher: only clinics the user really belongs to are accepted. */
export const switchClinicAction = async (clinicId: string): Promise<void> => {
  const user = await requireUser();
  const memberships = await listMemberships(user.id);
  if (!memberships.some((item) => item.clinic.id === clinicId)) return;
  (await cookies()).set(ACTIVE_CLINIC_COOKIE, clinicId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: ONE_YEAR_SECONDS,
  });
  redirect("/dashboard");
};
