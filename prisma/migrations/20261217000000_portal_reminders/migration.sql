-- Phase 5: patient portal and reminders.

-- Claimed by the reminder cron job before sending, so each reminder goes out at most once.
ALTER TABLE "Appointment" ADD COLUMN "reminderSentAt" TIMESTAMP(3);

-- Portal: link a signed-in user to their patient records in every clinic by email,
-- then list those patients' appointments (cross-clinic, so no clinicId prefix).
CREATE INDEX "Patient_lower_email_active_idx" ON "Patient" (lower("email")) WHERE "deletedAt" IS NULL;
CREATE INDEX "Patient_user_active_idx" ON "Patient" ("userId") WHERE "deletedAt" IS NULL;
CREATE INDEX "Appointment_patient_starts_active_idx" ON "Appointment" ("patientId", "startsAt" DESC) WHERE "deletedAt" IS NULL;

-- Reminder cron: upcoming active appointments whose reminder isn't sent yet.
CREATE INDEX "Appointment_reminder_due_idx" ON "Appointment" ("startsAt")
  WHERE "reminderSentAt" IS NULL AND "deletedAt" IS NULL AND "status" IN ('PENDING', 'CONFIRMED');
