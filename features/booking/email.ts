import "server-only";
import { appUrl } from "@/lib/app-url";
import { buildIcs } from "@/lib/email/ics";
import { sendEmail } from "@/lib/email/send";
import { AppointmentCancelledEmail } from "@/lib/email/templates/appointment-cancelled";
import { BookingConfirmationEmail } from "@/lib/email/templates/booking-confirmation";
import { PatientChangeEmail } from "@/lib/email/templates/patient-change";
import { notDeleted, withTenant, type ClinicId } from "@/lib/db/tenant";
import { NewBookingEmail } from "@/lib/email/templates/new-booking";
import { toLocalDate } from "@/lib/scheduling/calendar";
import { formatInTimeZone } from "@/lib/scheduling/timezone";
import {
  getBookingDetails,
  getClinicNotificationEmails,
  type PublicClinic,
} from "./service";

type BookingDetails = NonNullable<
  Awaited<ReturnType<typeof getBookingDetails>>
>;
type EmailClinic = Pick<
  PublicClinic,
  "id" | "name" | "timezone" | "address" | "phone"
>;

const organizerEmail = () => {
  const from = process.env.EMAIL_FROM ?? "";
  return /<([^>]+)>/.exec(from)?.[1] ?? (from || "no-reply@clinicsaas.local");
};

/** Where patients cancel or reschedule (signed in with their booking email). */
export const portalUrl = () => `${appUrl()}/portal`;

const sendPatientConfirmation = (
  clinic: EmailClinic,
  booking: BookingDetails,
  previousStartsAt?: Date,
) => {
  const when = formatInTimeZone(booking.startsAt, clinic.timezone);
  const ics = buildIcs({
    uid: `${booking.id}@clinicsaas`,
    startsAt: booking.startsAt,
    endsAt: booking.endsAt,
    summary: `${booking.service.name}, ${clinic.name}`,
    description: `With ${booking.doctor.name}`,
    location: clinic.address ?? undefined,
    organizerName: clinic.name,
    organizerEmail: organizerEmail(),
  });

  const previousWhen =
    previousStartsAt && formatInTimeZone(previousStartsAt, clinic.timezone);
  return sendEmail({
    to: booking.patient.email,
    subject: `${previousWhen ? "Moved" : "Booked"}: ${booking.service.name} at ${clinic.name}, ${when}`,
    react: BookingConfirmationEmail({
      patientName: booking.patient.name,
      clinicName: clinic.name,
      serviceName: booking.service.name,
      doctorName: booking.doctor.name,
      when,
      timeZone: clinic.timezone,
      address: clinic.address,
      phone: clinic.phone,
      manageUrl: portalUrl(),
      previousWhen,
    }),
    attachments: [
      {
        filename: "appointment.ics",
        content: ics,
        contentType: "text/calendar; charset=utf-8; method=PUBLISH",
      },
    ],
    idempotencyKey: `booking-confirmation/${booking.id}`,
  });
};

const sendClinicNotification = async (
  clinic: EmailClinic,
  booking: BookingDetails,
) => {
  const recipients = await getClinicNotificationEmails(clinic.id);
  if (recipients.length === 0) return;
  const when = formatInTimeZone(booking.startsAt, clinic.timezone);
  const date = toLocalDate(booking.startsAt, clinic.timezone);
  await Promise.all(
    recipients.map((to) =>
      sendEmail({
        to,
        subject: `New booking: ${booking.patient.name}, ${when}`,
        react: NewBookingEmail({
          clinicName: clinic.name,
          patientName: booking.patient.name,
          patientEmail: booking.patient.email,
          patientPhone: booking.patient.phone,
          serviceName: booking.service.name,
          when,
          notes: booking.notes,
          dashboardUrl: `${appUrl()}/dashboard/appointments?date=${date}`,
        }),
        idempotencyKey: `booking-notification/${booking.id}/${to}`,
      }),
    ),
  );
};

/**
 * Best-effort emails after a booking: always the patient's confirmation, and
 * the owners' notification for online bookings. Failures are logged, never thrown.
 */
export const sendBookingEmails = async (
  clinic: EmailClinic,
  appointmentId: string,
  { notifyClinic }: { notifyClinic: boolean },
) => {
  const booking = await getBookingDetails(clinic.id, appointmentId);
  if (!booking) return;
  const results = await Promise.allSettled([
    sendPatientConfirmation(clinic, booking),
    ...(notifyClinic ? [sendClinicNotification(clinic, booking)] : []),
  ]);
  for (const result of results) {
    if (result.status === "rejected") {
      console.error("[booking] email failed", result.reason);
    }
  }
};

type ClinicForEmail = EmailClinic & { slug: string };

const getEmailClinic = (clinicId: ClinicId) =>
  withTenant({ clinicId }, async (tx): Promise<ClinicForEmail | null> => {
    const clinic = await tx.clinic.findFirst({
      where: { id: clinicId, ...notDeleted },
      select: {
        name: true,
        slug: true,
        timezone: true,
        address: true,
        phone: true,
      },
    });
    return clinic && { id: clinicId, ...clinic };
  });

const notifyOwners = async (
  clinic: ClinicForEmail,
  booking: BookingDetails,
  change: { kind: "cancelled" | "rescheduled"; previousWhen?: string },
) => {
  const recipients = await getClinicNotificationEmails(clinic.id);
  const when = formatInTimeZone(booking.startsAt, clinic.timezone);
  const date = toLocalDate(booking.startsAt, clinic.timezone);
  await Promise.all(
    recipients.map((to) =>
      sendEmail({
        to,
        subject: `${change.kind === "cancelled" ? "Cancelled" : "Moved"}: ${booking.patient.name}, ${when}`,
        react: PatientChangeEmail({
          clinicName: clinic.name,
          patientName: booking.patient.name,
          serviceName: booking.service.name,
          kind: change.kind,
          when,
          previousWhen: change.previousWhen,
          dashboardUrl: `${appUrl()}/dashboard/appointments?view=day&date=${date}`,
        }),
        idempotencyKey: `patient-change/${booking.id}/${to}`,
      }),
    ),
  );
};

const logFailures = (results: PromiseSettledResult<unknown>[]) => {
  for (const result of results) {
    if (result.status === "rejected") {
      console.error("[booking] email failed", result.reason);
    }
  }
};

/**
 * Best-effort emails after a cancellation: the patient always, and the owners
 * when the patient cancelled online. Failures are logged, never thrown.
 */
export const sendCancellationEmails = async (
  clinicId: ClinicId,
  appointmentId: string,
  { cancelledBy }: { cancelledBy: "patient" | "clinic" },
) => {
  const clinic = await getEmailClinic(clinicId);
  const booking = await getBookingDetails(clinicId, appointmentId);
  if (!clinic || !booking) return;
  const when = formatInTimeZone(booking.startsAt, clinic.timezone);
  logFailures(
    await Promise.allSettled([
      sendEmail({
        to: booking.patient.email,
        subject: `Cancelled: ${booking.service.name} at ${clinic.name}, ${when}`,
        react: AppointmentCancelledEmail({
          patientName: booking.patient.name,
          clinicName: clinic.name,
          serviceName: booking.service.name,
          when,
          cancelledBy,
          rebookUrl: `${appUrl()}/c/${clinic.slug}`,
          phone: clinic.phone,
        }),
        idempotencyKey: `cancellation/${booking.id}`,
      }),
      ...(cancelledBy === "patient"
        ? [notifyOwners(clinic, booking, { kind: "cancelled" })]
        : []),
    ]),
  );
};

/** Best-effort emails after a patient moved an appointment online. */
export const sendRescheduleEmails = async (
  clinicId: ClinicId,
  appointmentId: string,
  previousStartsAt: Date,
) => {
  const clinic = await getEmailClinic(clinicId);
  const booking = await getBookingDetails(clinicId, appointmentId);
  if (!clinic || !booking) return;
  logFailures(
    await Promise.allSettled([
      sendPatientConfirmation(clinic, booking, previousStartsAt),
      notifyOwners(clinic, booking, {
        kind: "rescheduled",
        previousWhen: formatInTimeZone(previousStartsAt, clinic.timezone),
      }),
    ]),
  );
};
