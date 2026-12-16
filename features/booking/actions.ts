"use server";

import { redirect } from "next/navigation";
import {
  errorState,
  validationErrorState,
  type ActionState,
} from "@/lib/actions/action-state";
import { getLocale } from "@/lib/i18n/server";
import { translateState } from "@/lib/i18n/translate";
import { bookingSchema } from "./schemas";
import { getPublicClinic } from "./service";
import { submitBooking } from "./submit";

/**
 * Public action: patients book without an account. The clinic comes from the
 * slug, every input is validated, and the slot is re-checked server-side.
 */
export const bookAppointmentAction = async (
  clinicSlug: string,
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> =>
  translateState(await bookPublicly(clinicSlug, formData), await getLocale());

const bookPublicly = async (
  clinicSlug: string,
  formData: FormData,
): Promise<ActionState> => {
  const parsed = bookingSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validationErrorState(parsed.error, formData);

  const clinic = await getPublicClinic(clinicSlug);
  if (!clinic) return errorState("This clinic is not taking bookings.");

  const result = await submitBooking({ clinic, input: parsed.data, formData });
  if (!result.ok) return result.state;
  redirect(`/c/${clinic.slug}/booked/${result.appointmentId}`);
};
