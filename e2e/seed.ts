import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { e2eDatabase } from "../playwright.config";

export type SeededClinic = { slug: string; serviceName: string };

const id = () => `c${randomUUID().replaceAll("-", "")}`;

/**
 * Creates a UTC clinic open 09:00-17:00 every day with one 30-minute service.
 * Runs as the owner role with the app's RLS bypass flag, like `withSystem`.
 */
export const seedClinic = async (): Promise<SeededClinic> => {
  const client = new Client({ connectionString: e2eDatabase.owner });
  await client.connect();
  const slug = `e2e-${randomUUID().slice(0, 8)}`;
  const clinicId = id();
  const doctorId = id();
  try {
    await client.query("BEGIN");
    await client.query("SELECT set_config('app.bypass_rls', 'on', true)");
    await client.query(
      `INSERT INTO "Clinic" ("id", "name", "slug", "timezone", "updatedAt")
       VALUES ($1, 'E2E Clinic', $2, 'UTC', now())`,
      [clinicId, slug],
    );
    await client.query(
      `INSERT INTO "Doctor" ("id", "clinicId", "name", "updatedAt")
       VALUES ($1, $2, 'Dr E2E', now())`,
      [doctorId, clinicId],
    );
    for (const weekday of [0, 1, 2, 3, 4, 5, 6]) {
      await client.query(
        `INSERT INTO "AvailabilityRule" ("id", "clinicId", "doctorId", "weekday", "startMinute", "endMinute")
         VALUES ($1, $2, $3, $4, 540, 1020)`,
        [id(), clinicId, doctorId, weekday],
      );
    }
    await client.query(
      `INSERT INTO "Service" ("id", "clinicId", "name", "durationMinutes", "updatedAt")
       VALUES ($1, $2, 'Consultation', 30, now())`,
      [id(), clinicId],
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    await client.end();
  }
  return { slug, serviceName: "Consultation" };
};
