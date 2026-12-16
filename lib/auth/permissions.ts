import type { MembershipRole } from "@/lib/generated/prisma/enums";

/**
 * What each clinic role may do. This is the single source of truth for
 * authorization: guards, actions and the nav all read it.
 */
export type Permission =
  | "clinic.manage" // settings, slug, timezone
  | "billing.manage" // plan, checkout, Stripe customer portal
  | "team.manage" // invites, roles, removing members
  | "doctors.manage" // add/edit/remove doctor profiles
  | "services.manage"
  | "availability.manageAll" // any doctor's hours and time off
  | "availability.manageOwn" // own doctor profile only
  | "appointments.view"
  | "appointments.book" // book on a patient's behalf
  | "appointments.manageAll" // status changes for any doctor
  | "appointments.manageOwn" // status changes for own appointments only
  | "patients.view"
  | "audit.view" // clinic audit log
  | "analytics.view"; // clinic-wide booking metrics and revenue

const ROLE_PERMISSIONS: Record<MembershipRole, readonly Permission[]> = {
  OWNER: [
    "clinic.manage",
    "billing.manage",
    "team.manage",
    "doctors.manage",
    "services.manage",
    "availability.manageAll",
    "availability.manageOwn",
    "appointments.view",
    "appointments.book",
    "appointments.manageAll",
    "appointments.manageOwn",
    "patients.view",
    "audit.view",
    "analytics.view",
  ],
  STAFF: [
    "services.manage",
    "availability.manageAll",
    "appointments.view",
    "appointments.book",
    "appointments.manageAll",
    "patients.view",
    "analytics.view",
  ],
  DOCTOR: [
    "availability.manageOwn",
    "appointments.view",
    "appointments.book",
    "appointments.manageOwn",
    "patients.view",
  ],
};

export const ROLE_LABELS: Record<MembershipRole, string> = {
  OWNER: "Owner",
  DOCTOR: "Doctor",
  STAFF: "Staff",
};

export const ROLE_DESCRIPTIONS: Record<MembershipRole, string> = {
  OWNER: "Everything, including billing, settings and the team.",
  DOCTOR:
    "Sees the calendar and patients; manages their own hours and appointments.",
  STAFF:
    "Front desk: books and manages all appointments, services and schedules.",
};

/** Roles an owner can invite or assign (ownership is never granted by invite). */
export const ASSIGNABLE_ROLES = [
  "DOCTOR",
  "STAFF",
] as const satisfies readonly MembershipRole[];

export const can = (role: MembershipRole, permission: Permission): boolean =>
  ROLE_PERMISSIONS[role].includes(permission);

/** A member's identity in one clinic, as far as permissions are concerned. */
export type Actor = {
  role: MembershipRole;
  /** The member's own doctor profile in this clinic, if they have one. */
  doctorId: string | null;
};

const canForDoctor = (
  actor: Actor,
  doctorId: string,
  all: Permission,
  own: Permission,
) =>
  can(actor.role, all) ||
  (can(actor.role, own) &&
    actor.doctorId !== null &&
    actor.doctorId === doctorId);

export const canManageSchedule = (actor: Actor, doctorId: string) =>
  canForDoctor(
    actor,
    doctorId,
    "availability.manageAll",
    "availability.manageOwn",
  );

export const canManageAppointment = (actor: Actor, doctorId: string) =>
  canForDoctor(
    actor,
    doctorId,
    "appointments.manageAll",
    "appointments.manageOwn",
  );

/** Doctors whose schedule the actor may edit, out of `doctorIds`. */
export const manageableDoctorIds = (
  actor: Actor,
  doctorIds: readonly string[],
): string[] => doctorIds.filter((id) => canManageSchedule(actor, id));
