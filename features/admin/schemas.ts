import { z } from "zod";

/** Break-glass durations an admin can pick. The DB caps grants at one hour. */
export const GRANT_MINUTES = [15, 30, 60] as const;
export type GrantMinutes = (typeof GRANT_MINUTES)[number];

export const openGrantSchema = z.object({
  clinicId: z.cuid(),
  reason: z
    .string()
    .trim()
    .min(10, "Say why you need access (at least 10 characters).")
    .max(500),
  minutes: z.coerce.number().pipe(z.literal([...GRANT_MINUTES])),
});

export const revokeGrantSchema = z.object({
  clinicId: z.cuid(),
  grantId: z.cuid(),
});
