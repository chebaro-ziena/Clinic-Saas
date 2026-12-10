/**
 * Maps Postgres constraint violations (surfaced through Prisma) to domain errors.
 * Postgres SQLSTATE codes: 23P01 exclusion violation, 23505 unique violation.
 */

export class SlotUnavailableError extends Error {
  constructor() {
    super("This time slot is no longer available.");
    this.name = "SlotUnavailableError";
  }
}

export class IdempotencyConflictError extends Error {
  constructor(key: string) {
    super(
      `Idempotency key "${key}" was already used with a different request.`,
    );
    this.name = "IdempotencyConflictError";
  }
}

const collectErrorText = (error: unknown, depth = 0): string => {
  if (depth > 5 || error === null || typeof error !== "object") return "";
  const record = error as Record<string, unknown>;
  const own = ["code", "message", "originalCode", "constraint"]
    .map((field) => record[field])
    .filter((value) => typeof value === "string")
    .join(" ");
  const nested = ["cause", "meta"]
    .map((field) => collectErrorText(record[field], depth + 1))
    .join(" ");
  return `${own} ${nested}`;
};

export const isOverlapViolation = (error: unknown): boolean => {
  const text = collectErrorText(error);
  return text.includes("23P01") || text.includes("Appointment_no_overlap");
};

export const isUniqueViolation = (error: unknown): boolean => {
  const text = collectErrorText(error);
  return text.includes("23505") || text.includes("P2002");
};
