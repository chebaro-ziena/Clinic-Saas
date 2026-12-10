import { z } from "zod";

/** "25", "25.5", "25.50" to integer cents. */
const priceToCents = z
  .string()
  .trim()
  .regex(/^\d{1,6}(\.\d{1,2})?$/, "Enter a price like 25 or 25.50.")
  .transform((value) => Math.round(Number(value) * 100));

export const serviceSchema = z.object({
  name: z.string().trim().min(2, "At least 2 characters.").max(100),
  description: z
    .string()
    .trim()
    .max(500)
    .transform((value) => (value === "" ? null : value)),
  durationMinutes: z.coerce
    .number<string>()
    .int()
    .min(5, "At least 5 minutes.")
    .max(480, "At most 8 hours.")
    .refine((minutes) => minutes % 5 === 0, "Use steps of 5 minutes."),
  price: priceToCents,
  active: z
    .literal("on")
    .optional()
    .transform((value) => value === "on"),
});
export type ServiceInput = z.infer<typeof serviceSchema>;

export const formatPrice = (cents: number): string => (cents / 100).toFixed(2);
