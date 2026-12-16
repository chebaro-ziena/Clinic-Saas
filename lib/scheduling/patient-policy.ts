/** Patients can cancel or reschedule online until this long before the start. */
export const PATIENT_CHANGE_NOTICE_HOURS = 24;
/** Reminders go out this long before the appointment. */
export const REMINDER_LEAD_HOURS = 24;
/**
 * No reminder if it would arrive within this long after booking: the patient
 * just got the confirmation (e.g. booked 26 hours ahead).
 */
export const REMINDER_MIN_GAP_HOURS = 6;

const HOUR_MS = 60 * 60 * 1000;

/** Whether a patient may still cancel or reschedule online. */
export const canPatientChange = (startsAt: Date, now: Date) =>
  startsAt.getTime() - now.getTime() >= PATIENT_CHANGE_NOTICE_HOURS * HOUR_MS;

/** When the reminder for an appointment should go out (UTC). */
export const reminderAt = (startsAt: Date) =>
  new Date(startsAt.getTime() - REMINDER_LEAD_HOURS * HOUR_MS);

/**
 * Whether the reminder is due now: within the lead window, before the start,
 * and the appointment was booked well before the reminder time.
 */
export const isReminderDue = (
  { startsAt, createdAt }: { startsAt: Date; createdAt: Date },
  now: Date,
) => {
  const sendAt = reminderAt(startsAt).getTime();
  return (
    now.getTime() >= sendAt &&
    now < startsAt &&
    sendAt - createdAt.getTime() >= REMINDER_MIN_GAP_HOURS * HOUR_MS
  );
};
