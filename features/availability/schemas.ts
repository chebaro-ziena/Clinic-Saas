import { z } from "zod";
import {
  findScheduleProblem,
  WEEKDAYS,
  type WeeklySchedule,
} from "@/lib/scheduling/availability";

const intervalSchema = z.object({
  startMinute: z.number().int().min(0).max(1440),
  endMinute: z.number().int().min(0).max(1440),
});

const dayShape = Object.fromEntries(
  WEEKDAYS.map((weekday) => [String(weekday), z.array(intervalSchema).max(12)]),
) as Record<`${(typeof WEEKDAYS)[number]}`, z.ZodArray<typeof intervalSchema>>;

/** The editor posts the whole week as JSON in a hidden "schedule" field. */
export const weeklyScheduleSchema = z
  .string()
  .transform((raw, context) => {
    try {
      return JSON.parse(raw) as unknown;
    } catch {
      context.addIssue({ code: "custom", message: "Invalid schedule." });
      return z.NEVER;
    }
  })
  .pipe(z.object(dayShape))
  .transform((days) => days as unknown as WeeklySchedule)
  .superRefine((schedule, context) => {
    const problem = findScheduleProblem(schedule);
    if (problem) context.addIssue({ code: "custom", message: problem });
  });

const localDateTime = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Choose a date and time.");

export const timeOffSchema = z
  .object({
    startsAt: localDateTime,
    endsAt: localDateTime,
    reason: z
      .string()
      .trim()
      .max(200)
      .transform((value) => (value === "" ? null : value)),
  })
  .refine((value) => value.endsAt > value.startsAt, {
    message: "End must be after start.",
    path: ["endsAt"],
  });
export type TimeOffInput = z.infer<typeof timeOffSchema>;
