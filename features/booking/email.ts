import "server-only";
import { buildIcs } from "@/lib/email/ics";
import { sendEmail } from "@/lib/email/send";
import { BookingConfirmationEmail } from "@/lib/email/templates/booking-confirmation";
import { formatInTimeZone } from "@/lib/scheduling/timezone";
import type { PublicClinic } from "./service";

type ConfirmationInput = {
  clinic: Pick<PublicClinic, "name" | "timezone" | "address" | "phone">;
  appointment: {
    id: string;
    startsAt: Date;
    endsAt: Date;
    serviceName: string;
    doctorName: string;
    patientName: string;
    patientEmail: string;
  };
};

const organizerEmail = () => {
  const from = process.env.EMAIL_FROM ?? "";
  return /<([^>]+)>/.exec(from)?.[1] ?? (from || "no-reply@clinicsaas.local");
};

export const sendBookingConfirmation = ({
  clinic,
  appointment,
}: ConfirmationInput) => {
  const when = formatInTimeZone(appointment.startsAt, clinic.timezone);
  const ics = buildIcs({
    uid: `${appointment.id}@clinicsaas`,
    startsAt: appointment.startsAt,
    endsAt: appointment.endsAt,
    summary: `${appointment.serviceName}, ${clinic.name}`,
    description: `With ${appointment.doctorName}`,
    location: clinic.address ?? undefined,
    organizerName: clinic.name,
    organizerEmail: organizerEmail(),
  });

  return sendEmail({
    to: appointment.patientEmail,
    subject: `Booked: ${appointment.serviceName} at ${clinic.name}, ${when}`,
    react: BookingConfirmationEmail({
      patientName: appointment.patientName,
      clinicName: clinic.name,
      serviceName: appointment.serviceName,
      doctorName: appointment.doctorName,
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
    idempotencyKey: `booking-confirmation/${appointment.id}`,
  });
};
