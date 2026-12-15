import "server-only";
import { appUrl } from "@/lib/app-url";
import { buildIcs } from "@/lib/email/ics";
import { sendEmail } from "@/lib/email/send";
import { BookingConfirmationEmail } from "@/lib/email/templates/booking-confirmation";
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

const sendPatientConfirmation = (
  clinic: EmailClinic,
  booking: BookingDetails,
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

  return sendEmail({
    to: booking.patient.email,
    subject: `Booked: ${booking.service.name} at ${clinic.name}, ${when}`,
    react: BookingConfirmationEmail({
      patientName: booking.patient.name,
      clinicName: clinic.name,
      serviceName: booking.service.name,
      doctorName: booking.doctor.name,
      when,
      timeZone: clinic.timezone,
      address: clinic.address,
      phone: clinic.phone,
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
