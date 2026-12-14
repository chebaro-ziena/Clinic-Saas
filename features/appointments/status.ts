import type { AppointmentStatus } from "@/lib/generated/prisma/enums";

export const STATUS_LABELS: Record<AppointmentStatus, string> = {
  PENDING: "Pending",
  CONFIRMED: "Confirmed",
  COMPLETED: "Completed",
  NO_SHOW: "No-show",
  CANCELLED: "Cancelled",
};

/** Statuses that hold the slot (matches the `Appointment_no_overlap` constraint). */
export const ACTIVE_STATUSES = [
  "PENDING",
  "CONFIRMED",
] as const satisfies readonly AppointmentStatus[];

const TRANSITIONS: Record<AppointmentStatus, readonly AppointmentStatus[]> = {
  PENDING: ["CONFIRMED", "CANCELLED"],
  CONFIRMED: ["COMPLETED", "NO_SHOW", "CANCELLED"],
  // Fix a wrong outcome. Reopening is not allowed: the slot may be taken.
  COMPLETED: ["NO_SHOW"],
  NO_SHOW: ["COMPLETED"],
  // Final: re-activating could double-book. Book again instead.
  CANCELLED: [],
};

/** Outcomes can only be recorded once the appointment has started. */
const NEEDS_STARTED: readonly AppointmentStatus[] = ["COMPLETED", "NO_SHOW"];

export type TransitionCheck =
  { allowed: true } | { allowed: false; reason: string };

export const checkTransition = (
  from: AppointmentStatus,
  to: AppointmentStatus,
  { startsAt, now = new Date() }: { startsAt: Date; now?: Date },
): TransitionCheck => {
  if (from === to) {
    return { allowed: false, reason: `Already ${STATUS_LABELS[to]}.` };
  }
  if (!TRANSITIONS[from].includes(to)) {
    return {
      allowed: false,
      reason: `A ${STATUS_LABELS[from].toLowerCase()} appointment can't become ${STATUS_LABELS[to].toLowerCase()}.`,
    };
  }
  if (NEEDS_STARTED.includes(to) && startsAt > now) {
    return {
      allowed: false,
      reason: "This appointment hasn't started yet.",
    };
  }
  return { allowed: true };
};

/** Status changes to offer in the UI for one appointment. */
export const nextStatuses = (
  from: AppointmentStatus,
  startsAt: Date,
  now = new Date(),
): AppointmentStatus[] =>
  TRANSITIONS[from].filter(
    (to) => checkTransition(from, to, { startsAt, now }).allowed,
  );
