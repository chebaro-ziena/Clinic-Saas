"use server";

import { redirect } from "next/navigation";
import { after } from "next/server";
import {
  errorState,
  validationErrorState,
  type ActionState,
} from "@/lib/actions/action-state";
import {
  IdempotencyConflictError,
  SlotUnavailableError,
} from "@/lib/db/errors";
import { sendBookingConfirmation } from "./email";
import { bookingSchema } from "./schemas";
import {
  bookAppointment,
  BookingNotAllowedError,
  getBookingDetails,
  getPublicClinic,
} from "./service";

/**
 * Public action: patients book without an account. The clinic comes from the
 * slug, every input is validated, and the slot is re-checked server-side.
 */
export const bookAppointmentAction = async (
  clinicSlug: string,
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> => {
  const parsed = bookingSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validationErrorState(parsed.error, formData);

  const clinic = await getPublicClinic(clinicSlug);
  if (!clinic) return errorState("This clinic is not taking bookings.");

  let appointmentId: string;
  try {
    const result = await bookAppointment(clinic, parsed.data);
    appointmentId = result.appointmentId;
    if (result.created) {
      after(async () => {
        const details = await getBookingDetails(clinic.id, appointmentId);
        if (!details) return;
        await sendBookingConfirmation({
          clinic,
          appointment: {
            id: details.id,
            startsAt: details.startsAt,
            endsAt: details.endsAt,
            serviceName: details.service.name,
            doctorName: details.doctor.name,
            patientName: details.patient.name,
            patientEmail: details.patient.email,
          },
        }).catch((error: unknown) => {
          console.error("[booking] confirmation email failed", error);
        });
      });
    }
  } catch (error) {
    if (error instanceof SlotUnavailableError) {
      return errorState(
        "Sorry, that time was just taken. Please pick another slot.",
        { formData },
      );
    }
    if (error instanceof BookingNotAllowedError) {
      return errorState(error.message, { formData });
    }
    if (error instanceof IdempotencyConflictError) {
      return errorState("Please reload the page and try again.");
    }
    throw error;
  }

  redirect(`/c/${clinic.slug}/booked/${appointmentId}`);
};
