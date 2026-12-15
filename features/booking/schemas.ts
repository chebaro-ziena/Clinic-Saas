import { z } from "zod";
import { isLocalDate } from "@/lib/scheduling/slots";

/** How far ahead patients can book, in days (today included). */
export const BOOKING_WINDOW_DAYS = 30;
/** Slots must start at least this long after now. */
export const MIN_NOTICE_MINUTES = 60;

export const localDateSchema = z
  .string()
  .refine(isLocalDate, "Pick a valid date.");

export const bookingSchema = z.object({
  serviceId: z.cuid("Pick a service."),
  doctorId: z.cuid("Pick a doctor."),
  startsAt: z.iso.datetime({ message: "Pick a time." }).pipe(z.coerce.date()),
  name: z.string().trim().min(2, "At least 2 characters.").max(100),
  email: z.email("Enter a valid email.").trim().toLowerCase().max(254),
  phone: z
    .string()
    .trim()
    .max(30)
    .regex(/^[+\d\s().-]*$/, "Use digits, spaces and + ( ) - only.")
    .transform((value) => (value === "" ? null : value)),
  notes: z
    .string()
    .trim()
    .max(500)
    .transform((value) => (value === "" ? null : value)),
  idempotencyKey: z.uuid("Please reload the page and try again."),
});
export type BookingInput = z.infer<typeof bookingSchema>;
