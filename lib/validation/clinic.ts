import { z } from "zod";

/** Shape of the flexible `Clinic.details` JSONB column. Extend as needed. */
export const clinicDetailsSchema = z
  .object({
    description: z.string().max(2000).optional(),
    website: z.url().optional(),
    languages: z.array(z.string().min(2).max(10)).max(20).optional(),
    specialties: z.array(z.string().max(100)).max(50).optional(),
    socialLinks: z.record(z.string().max(30), z.url()).optional(),
    amenities: z.array(z.string().max(100)).max(50).optional(),
    cancellationPolicyHours: z.number().int().min(0).max(720).optional(),
  })
  .strict();

export type ClinicDetails = z.infer<typeof clinicDetailsSchema>;
