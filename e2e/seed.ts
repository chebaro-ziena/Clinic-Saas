import { createHash, randomBytes, randomUUID } from "node:crypto";
import { Client } from "pg";
import { e2eDatabase } from "../playwright.config";

export type SeededClinic = {
  clinicId: string;
  doctorId: string;
  serviceId: string;
  slug: string;
  serviceName: string;
  /** Database session token for the owner (cookie `authjs.session-token`). */
  sessionToken: string;
};

export type SeedOptions = {
  /** Put the free trial in the past (clinic is gated until it subscribes). */
  trialEnded?: boolean;
  /** Link this Stripe customer id (Subscription row, INCOMPLETE). */
  stripeCustomerId?: string;
  /** Past appointments to create, as patient names (yesterday 10:00, 10:30, ...). */
  pastAppointments?: string[];
};

const id = () => `c${randomUUID().replaceAll("-", "")}`;

const yesterdayAt = (minute: number) => {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() - 1);
  date.setUTCHours(0, minute, 0, 0);
  return date;
};

/**
 * Creates a UTC clinic open 09:00-17:00 every day with one 30-minute service,
 * and an owner with a signed-in database session.
 * Runs as the owner role with the app's RLS bypass flag, like `withSystem`.
 */
export const seedClinic = async ({
  pastAppointments = [],
  trialEnded = false,
  stripeCustomerId,
}: SeedOptions = {}): Promise<SeededClinic> => {
  const client = new Client({ connectionString: e2eDatabase.owner });
  await client.connect();
  const slug = `e2e-${randomUUID().slice(0, 8)}`;
  const clinicId = id();
  const doctorId = id();
  const serviceId = id();
  const userId = id();
  const sessionToken = randomUUID();
  const query = (sql: string, values: unknown[] = []) =>
    client.query(sql, values);
  try {
    await query("BEGIN");
    await query("SELECT set_config('app.bypass_rls', 'on', true)");
    await query(
      `INSERT INTO "User" ("id", "email", "name", "role", "updatedAt")
       VALUES ($1, $2, 'Owner E2E', 'DOCTOR', now())`,
      [userId, `${slug}@example.com`],
    );
    await query(
      `INSERT INTO "Session" ("sessionToken", "userId", "expires")
       VALUES ($1, $2, now() + interval '1 day')`,
      [sessionToken, userId],
    );
    await query(
      `INSERT INTO "Clinic" ("id", "name", "slug", "timezone", "trialEndsAt", "updatedAt")
       VALUES ($1, 'E2E Clinic', $2, 'UTC', now() + $3::interval, now())`,
      [clinicId, slug, trialEnded ? "-1 day" : "14 days"],
    );
    if (stripeCustomerId) {
      await query(
        `INSERT INTO "Subscription" ("id", "clinicId", "stripeCustomerId", "updatedAt")
         VALUES ($1, $2, $3, now())`,
        [id(), clinicId, stripeCustomerId],
      );
    }
    await query(
      `INSERT INTO "Membership" ("id", "userId", "clinicId", "role")
       VALUES ($1, $2, $3, 'OWNER')`,
      [id(), userId, clinicId],
    );
    await query(
      `INSERT INTO "Doctor" ("id", "clinicId", "userId", "name", "updatedAt")
       VALUES ($1, $2, $3, 'Dr E2E', now())`,
      [doctorId, clinicId, userId],
    );
    for (const weekday of [0, 1, 2, 3, 4, 5, 6]) {
      await query(
        `INSERT INTO "AvailabilityRule" ("id", "clinicId", "doctorId", "weekday", "startMinute", "endMinute")
         VALUES ($1, $2, $3, $4, 540, 1020)`,
        [id(), clinicId, doctorId, weekday],
      );
    }
    await query(
      `INSERT INTO "Service" ("id", "clinicId", "name", "durationMinutes", "updatedAt")
       VALUES ($1, $2, 'Consultation', 30, now())`,
      [serviceId, clinicId],
    );
    for (const [index, name] of pastAppointments.entries()) {
      const patientId = id();
      const startsAt = yesterdayAt(600 + index * 30);
      await query(
        `INSERT INTO "Patient" ("id", "clinicId", "name", "email", "updatedAt")
         VALUES ($1, $2, $3, $4, now())`,
        [patientId, clinicId, name, `${patientId}@example.com`],
      );
      await query(
        `INSERT INTO "Appointment" ("id", "clinicId", "doctorId", "serviceId", "patientId", "startsAt", "endsAt", "status", "updatedAt")
         VALUES ($1, $2, $3, $4, $5, $6, $7, 'CONFIRMED', now())`,
        [
          id(),
          clinicId,
          doctorId,
          serviceId,
          patientId,
          startsAt.toISOString(),
          new Date(startsAt.getTime() + 30 * 60_000).toISOString(),
        ],
      );
    }
    await query("COMMIT");
  } catch (error) {
    await query("ROLLBACK");
    throw error;
  } finally {
    await client.end();
  }
  return {
    clinicId,
    doctorId,
    serviceId,
    slug,
    serviceName: "Consultation",
    sessionToken,
  };
};

export type SeededInvite = {
  token: string;
  /** Session token of the invited (already signed-in) user. */
  inviteeSessionToken: string;
};

/** Creates an open STAFF invite for a new signed-in user of `clinicId`. */
export const seedInvite = async (clinicId: string): Promise<SeededInvite> => {
  const client = new Client({ connectionString: e2eDatabase.owner });
  await client.connect();
  const token = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const userId = id();
  const email = `invitee-${randomUUID().slice(0, 8)}@example.com`;
  const inviteeSessionToken = randomUUID();
  try {
    await client.query("BEGIN");
    await client.query("SELECT set_config('app.bypass_rls', 'on', true)");
    await client.query(
      `INSERT INTO "User" ("id", "email", "name", "updatedAt")
       VALUES ($1, $2, 'Sam Staff', now())`,
      [userId, email],
    );
    await client.query(
      `INSERT INTO "Session" ("sessionToken", "userId", "expires")
       VALUES ($1, $2, now() + interval '1 day')`,
      [inviteeSessionToken, userId],
    );
    await client.query(
      `INSERT INTO "Invitation" ("id", "clinicId", "email", "role", "tokenHash", "expiresAt", "updatedAt")
       VALUES ($1, $2, $3, 'STAFF', $4, now() + interval '7 days', now())`,
      [id(), clinicId, email, tokenHash],
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    await client.end();
  }
  return { token, inviteeSessionToken };
};

export type SeededPatient = {
  email: string;
  sessionToken: string;
  appointmentId: string;
  /** Start of the seeded appointment (UTC, 10:00 three days from now). */
  startsAt: Date;
};

/** A signed-in patient user with one confirmed appointment in the clinic. */
export const seedPatient = async (
  clinic: SeededClinic,
): Promise<SeededPatient> => {
  const client = new Client({ connectionString: e2eDatabase.owner });
  await client.connect();
  const email = `patient-${randomUUID().slice(0, 8)}@example.com`;
  const userId = id();
  const patientId = id();
  const appointmentId = id();
  const sessionToken = randomUUID();
  const startsAt = new Date();
  startsAt.setUTCDate(startsAt.getUTCDate() + 3);
  startsAt.setUTCHours(10, 0, 0, 0);
  try {
    await client.query("BEGIN");
    await client.query("SELECT set_config('app.bypass_rls', 'on', true)");
    await client.query(
      `INSERT INTO "User" ("id", "email", "name", "updatedAt") VALUES ($1, $2, 'Pia Patient', now())`,
      [userId, email],
    );
    await client.query(
      `INSERT INTO "Session" ("sessionToken", "userId", "expires")
       VALUES ($1, $2, now() + interval '1 day')`,
      [sessionToken, userId],
    );
    await client.query(
      `INSERT INTO "Patient" ("id", "clinicId", "name", "email", "updatedAt")
       VALUES ($1, $2, 'Pia Patient', $3, now())`,
      [patientId, clinic.clinicId, email],
    );
    await client.query(
      `INSERT INTO "Appointment" ("id", "clinicId", "doctorId", "serviceId", "patientId", "startsAt", "endsAt", "status", "updatedAt")
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'CONFIRMED', now())`,
      [
        appointmentId,
        clinic.clinicId,
        clinic.doctorId,
        clinic.serviceId,
        patientId,
        // ISO strings: node-postgres would send Dates in the machine's local
        // time, and "timestamp" columns drop the offset.
        startsAt.toISOString(),
        new Date(startsAt.getTime() + 30 * 60_000).toISOString(),
      ],
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    await client.end();
  }
  return { email, sessionToken, appointmentId, startsAt };
};

/** A platform super-admin (`User.role = ADMIN`) with a signed-in session. */
export const seedAdmin = async (): Promise<{ sessionToken: string }> => {
  const client = new Client({ connectionString: e2eDatabase.owner });
  await client.connect();
  const userId = id();
  const sessionToken = randomUUID();
  try {
    await client.query(
      `INSERT INTO "User" ("id", "email", "name", "role", "updatedAt")
       VALUES ($1, $2, 'Admin E2E', 'ADMIN', now())`,
      [userId, `admin-${userId}@example.com`],
    );
    await client.query(
      `INSERT INTO "Session" ("sessionToken", "userId", "expires")
       VALUES ($1, $2, now() + interval '1 day')`,
      [sessionToken, userId],
    );
  } finally {
    await client.end();
  }
  return { sessionToken };
};
