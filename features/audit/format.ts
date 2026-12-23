import type { AuditAction } from "@/lib/generated/prisma/enums";

/** Columns that change on every write and say nothing about what happened. */
const NOISE_FIELDS = new Set(["updatedAt"]);

/** Columns never shown in the viewer (secrets or internal bookkeeping). */
const HIDDEN_FIELDS = new Set(["stripeCustomerId", "stripeSubscriptionId"]);

export const AUDIT_ACTION_LABELS: Record<AuditAction, string> = {
  INSERT: "Created",
  UPDATE: "Updated",
  DELETE: "Deleted",
  SOFT_DELETE: "Removed",
  RESTORE: "Restored",
};

export const AUDIT_TABLE_LABELS: Record<string, string> = {
  Clinic: "Clinic",
  Membership: "Team member",
  Doctor: "Doctor",
  Service: "Service",
  AvailabilityRule: "Working hours",
  TimeOff: "Time off",
  Patient: "Patient",
  Appointment: "Appointment",
  Subscription: "Subscription",
  Payment: "Payment",
  AccessGrant: "Platform support access",
};

export type FieldChange = {
  field: string;
  before: string | null;
  after: string | null;
};

type JsonRecord = Record<string, unknown>;

const isRecord = (value: unknown): value is JsonRecord =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const display = (value: unknown): string | null => {
  if (value === null || value === undefined) return null;
  if (typeof value === "string") return value;
  return JSON.stringify(value);
};

const isShown = (field: string) =>
  !NOISE_FIELDS.has(field) && !HIDDEN_FIELDS.has(field);

/**
 * The fields an audit entry touched, in a stable order. Updates list only the
 * fields whose value changed; inserts and deletes list every shown field.
 */
export const changedFields = (
  oldData: unknown,
  newData: unknown,
): FieldChange[] => {
  const before = isRecord(oldData) ? oldData : {};
  const after = isRecord(newData) ? newData : {};
  const fields = [...new Set([...Object.keys(before), ...Object.keys(after)])]
    .filter(isShown)
    .sort();
  return fields
    .map((field) => ({
      field,
      before: display(before[field]),
      after: display(after[field]),
    }))
    .filter((change) => change.before !== change.after);
};

/** A short label for the record, e.g. a patient's or service's name. */
export const recordLabel = (oldData: unknown, newData: unknown) => {
  const data = isRecord(newData) ? newData : isRecord(oldData) ? oldData : {};
  const name = data.name ?? data.email ?? data.status ?? data.reason;
  return typeof name === "string" ? name : null;
};
