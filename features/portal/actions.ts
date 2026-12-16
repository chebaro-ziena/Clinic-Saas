"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  sendCancellationEmails,
  sendRescheduleEmails,
} from "@/features/booking/email";
import { BookingNotAllowedError } from "@/features/booking/service";
import {
  errorState,
  successState,
  type ActionState,
} from "@/lib/actions/action-state";
import { getLocale } from "@/lib/i18n/server";
import { translateState } from "@/lib/i18n/translate";
import { requireUser } from "@/lib/auth/guards";
import { SlotUnavailableError } from "@/lib/db/errors";
import { cancelSchema, rescheduleSchema } from "./schemas";
import { cancelAsPatient, rescheduleAsPatient } from "./service";

/**
 * Portal actions have no clinic membership (rule 3 exception): the guard is
 * the signed-in user, and the service checks they own the appointment.
 */
const requirePatient = async () => {
  const user = await requireUser();
  if (!user.email) redirect("/sign-in?callbackUrl=/portal");
  return { id: user.id, email: user.email };
};

const cancelAppointment = async (
  appointmentId: string,
  from: string,
): Promise<ActionState> => {
  const user = await requirePatient();
  const parsed = cancelSchema.safeParse({ appointmentId, from });
  if (!parsed.success) return errorState("This appointment no longer exists.");

  const result = await cancelAsPatient(user, parsed.data);
  if (!result.ok) return errorState(result.message);
  await sendCancellationEmails(result.clinicId, parsed.data.appointmentId, {
    cancelledBy: "patient",
  });
  revalidatePath("/portal");
  return successState("Appointment cancelled. The clinic has been told.");
};

const rescheduleAppointment = async (
  formData: FormData,
): Promise<ActionState> => {
  const user = await requirePatient();
  const parsed = rescheduleSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return errorState("Pick a time and try again.");

  let result;
  try {
    result = await rescheduleAsPatient(user, parsed.data);
  } catch (error) {
    if (error instanceof SlotUnavailableError) {
      return errorState("That time was just taken. Please pick another one.");
    }
    if (error instanceof BookingNotAllowedError)
      return errorState(error.message);
    throw error;
  }
  await sendRescheduleEmails(
    result.clinicId,
    result.appointmentId,
    new Date(result.previousStartsAt),
  );
  revalidatePath("/portal");
  redirect("/portal?moved=1");
};

/** Results are translated into the patient's language. */
export const cancelAppointmentAction = async (
  appointmentId: string,
  from: string,
): Promise<ActionState> =>
  translateState(
    await cancelAppointment(appointmentId, from),
    await getLocale(),
  );

export const rescheduleAppointmentAction = async (
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> =>
  translateState(await rescheduleAppointment(formData), await getLocale());
