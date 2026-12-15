"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import {
  errorState,
  successState,
  validationErrorState,
  type ActionState,
} from "@/lib/actions/action-state";
import { bookingSchema } from "@/features/booking/schemas";
import { getPublicClinic } from "@/features/booking/service";
import { sendCancellationEmails } from "@/features/booking/email";
import { submitBooking } from "@/features/booking/submit";
import { requirePermission } from "@/lib/auth/guards";
import { AppointmentStatus } from "@/lib/generated/prisma/enums";
import { toLocalDate } from "@/lib/scheduling/calendar";
import { STATUS_LABELS } from "./status";
import { setAppointmentStatus } from "./service";

const statusChangeSchema = z.object({
  appointmentId: z.cuid(),
  from: z.enum(AppointmentStatus),
  to: z.enum(AppointmentStatus),
});

export const setAppointmentStatusAction = async (
  appointmentId: string,
  from: string,
  to: string,
): Promise<ActionState> => {
  const member = await requirePermission("appointments.view");
  const parsed = statusChangeSchema.safeParse({ appointmentId, from, to });
  if (!parsed.success) return errorState("This appointment no longer exists.");

  const result = await setAppointmentStatus(member, parsed.data.appointmentId, {
    from: parsed.data.from,
    to: parsed.data.to,
  });
  revalidatePath("/dashboard", "layout");
  if (result.ok && parsed.data.to === "CANCELLED") {
    await sendCancellationEmails(member.clinicId, parsed.data.appointmentId, {
      cancelledBy: "clinic",
    });
  }
  if (result.ok) {
    return successState(
      `Marked as ${STATUS_LABELS[parsed.data.to].toLowerCase()}.`,
    );
  }
  return errorState(
    result.reason === "not_found"
      ? "This appointment no longer exists."
      : result.message,
  );
};

/** Staff book on a patient's behalf (phone or walk-in), with the same slot rules. */
export const staffBookAppointmentAction = async (
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> => {
  const member = await requirePermission("appointments.book");
  const parsed = bookingSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validationErrorState(parsed.error, formData);

  const clinic = await getPublicClinic(member.clinic.slug);
  if (!clinic) return errorState("Your clinic has no doctor profile.");

  const result = await submitBooking({
    clinic,
    input: parsed.data,
    formData,
    actorUserId: member.userId,
  });
  if (!result.ok) return result.state;

  revalidatePath("/dashboard", "layout");
  const date = toLocalDate(parsed.data.startsAt, clinic.timezone);
  redirect(`/dashboard/appointments?view=day&date=${date}&booked=1`);
};
