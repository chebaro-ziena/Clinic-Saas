import "server-only";
import { portalUrl } from "@/features/booking/email";
import { getBookingDetails } from "@/features/booking/service";
import { accessFromBilling, loadClinicBilling } from "@/lib/billing/service";
import {
  notDeleted,
  toClinicId,
  withSystem,
  type ClinicId,
} from "@/lib/db/tenant";
import { sendEmail } from "@/lib/email/send";
import { AppointmentReminderEmail } from "@/lib/email/templates/appointment-reminder";
import {
  isReminderDue,
  REMINDER_LEAD_HOURS,
  REMINDER_MIN_GAP_HOURS,
} from "@/lib/scheduling/patient-policy";
import { formatInTimeZone } from "@/lib/scheduling/timezone";

/** Per run; the job runs hourly, so a backlog drains over a few runs. */
const BATCH_SIZE = 200;
const HOUR_MS = 60 * 60 * 1000;

type Candidate = {
  id: string;
  clinicId: string;
  startsAt: Date;
  createdAt: Date;
};

/**
 * Upcoming active appointments whose reminder is due and not yet claimed, in
 * every clinic (trusted cron, so system scope). Uses `Appointment_reminder_due_idx`.
 */
export const findDueReminders = (now: Date) =>
  withSystem(async (tx) => {
    const until = new Date(now.getTime() + REMINDER_LEAD_HOURS * HOUR_MS);
    const rows = await tx.$queryRaw<Candidate[]>`
      SELECT "id", "clinicId", "startsAt", "createdAt" FROM "Appointment"
      WHERE "reminderSentAt" IS NULL AND "deletedAt" IS NULL
        AND "status" IN ('PENDING', 'CONFIRMED')
        AND "startsAt" > ${now} AND "startsAt" <= ${until}
        AND "createdAt" <= "startsAt" - make_interval(hours => ${REMINDER_LEAD_HOURS + REMINDER_MIN_GAP_HOURS})
      ORDER BY "startsAt"
      LIMIT ${BATCH_SIZE}`;
    // The SQL narrows the set; the pure rule stays the single source of truth.
    return rows.filter((row) => isReminderDue(row, now));
  });

/** Claims a reminder (at most once, even if two runs overlap). */
const claimReminder = (id: string, now: Date) =>
  withSystem(async (tx) => {
    const { count } = await tx.appointment.updateMany({
      where: {
        id,
        reminderSentAt: null,
        status: { in: ["PENDING", "CONFIRMED"] },
        ...notDeleted,
      },
      data: { reminderSentAt: now },
    });
    return count === 1;
  });

/** Gives a claim back after a failed send, so the next run retries. */
const releaseReminder = (id: string) =>
  withSystem((tx) =>
    tx.appointment.updateMany({
      where: { id },
      data: { reminderSentAt: null },
    }),
  );

const loadClinic = (clinicId: ClinicId, now: Date) =>
  withSystem(async (tx) => {
    const clinic = await tx.clinic.findFirst({
      where: { id: clinicId, ...notDeleted },
      select: { name: true, timezone: true, address: true, phone: true },
    });
    if (!clinic) return null;
    const active = accessFromBilling(
      await loadClinicBilling(tx, clinicId),
      now,
    ).active;
    return { ...clinic, active };
  });

export type ReminderRun = {
  due: number;
  sent: number;
  /** Clinic deleted or without an active subscription or trial. */
  skipped: number;
  /** Already claimed by an overlapping run. */
  claimed: number;
  failed: number;
};

/**
 * Sends the reminders that are due. Each is claimed before sending, so it goes
 * out at most once; a failed send is released and retried on the next run.
 */
export const sendDueReminders = async (
  now = new Date(),
): Promise<ReminderRun> => {
  const due = await findDueReminders(now);
  const run: ReminderRun = {
    due: due.length,
    sent: 0,
    skipped: 0,
    claimed: 0,
    failed: 0,
  };
  const clinics = new Map<string, Awaited<ReturnType<typeof loadClinic>>>();

  for (const candidate of due) {
    const clinicId = toClinicId(candidate.clinicId);
    if (!clinics.has(clinicId))
      clinics.set(clinicId, await loadClinic(clinicId, now));
    const clinic = clinics.get(clinicId);
    if (!clinic?.active) {
      run.skipped += 1;
      continue;
    }
    if (!(await claimReminder(candidate.id, now))) {
      run.claimed += 1;
      continue;
    }
    try {
      const booking = await getBookingDetails(clinicId, candidate.id);
      if (!booking) throw new Error(`appointment ${candidate.id} disappeared`);
      await sendEmail({
        to: booking.patient.email,
        subject: `Reminder: ${booking.service.name} at ${clinic.name}, ${formatInTimeZone(booking.startsAt, clinic.timezone)}`,
        react: AppointmentReminderEmail({
          patientName: booking.patient.name,
          clinicName: clinic.name,
          serviceName: booking.service.name,
          doctorName: booking.doctor.name,
          when: formatInTimeZone(booking.startsAt, clinic.timezone),
          timeZone: clinic.timezone,
          address: clinic.address,
          phone: clinic.phone,
          manageUrl: portalUrl(),
        }),
        idempotencyKey: `reminder/${candidate.id}`,
      });
      run.sent += 1;
    } catch (error) {
      console.error(`[reminders] ${candidate.id} failed`, error);
      await releaseReminder(candidate.id);
      run.failed += 1;
    }
  }
  return run;
};
