import { z } from "zod";
import { AppointmentStatus } from "@/lib/generated/prisma/enums";

export const cancelSchema = z.object({
  appointmentId: z.cuid(),
  from: z.enum(AppointmentStatus),
});

export const rescheduleSchema = z.object({
  appointmentId: z.cuid(),
  startsAt: z.iso.datetime({ message: "Pick a time." }).pipe(z.coerce.date()),
  /** Generated once per reschedule attempt on the client (rule 5). */
  idempotencyKey: z.uuid("Please reload the page and try again."),
});
