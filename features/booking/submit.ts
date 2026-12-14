import "server-only";
import { after } from "next/server";
import { errorState, type ActionState } from "@/lib/actions/action-state";
import {
  IdempotencyConflictError,
  SlotUnavailableError,
} from "@/lib/db/errors";
import { sendBookingEmails } from "./email";
import type { BookingInput } from "./schemas";
import {
  bookAppointment,
  BookingNotAllowedError,
  type PublicClinic,
} from "./service";

type SubmitResult =
  { ok: true; appointmentId: string } | { ok: false; state: ActionState };

/**
 * Shared by the public and the staff booking actions: books the slot, maps
 * domain errors to form states, and sends emails after the response.
 */
export const submitBooking = async ({
  clinic,
  input,
  formData,
  actorUserId,
}: {
  clinic: PublicClinic;
  input: BookingInput;
  formData: FormData;
  /** Set when staff book; their bookings don't notify the clinic. */
  actorUserId?: string;
}): Promise<SubmitResult> => {
  try {
    const result = await bookAppointment(clinic, input, { actorUserId });
    if (result.created) {
      after(() =>
        sendBookingEmails(clinic, result.appointmentId, {
          notifyClinic: !actorUserId,
        }),
      );
    }
    return { ok: true, appointmentId: result.appointmentId };
  } catch (error) {
    if (error instanceof SlotUnavailableError) {
      return {
        ok: false,
        state: errorState(
          "Sorry, that time was just taken. Please pick another slot.",
          { formData },
        ),
      };
    }
    if (error instanceof BookingNotAllowedError) {
      return { ok: false, state: errorState(error.message, { formData }) };
    }
    if (error instanceof IdempotencyConflictError) {
      return {
        ok: false,
        state: errorState("Please reload the page and try again."),
      };
    }
    throw error;
  }
};
