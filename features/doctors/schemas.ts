import { z } from "zod";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => (value === "" ? null : value));

export const doctorSchema = z.object({
  name: z.string().trim().min(2, "At least 2 characters.").max(100),
  specialty: optionalText(100),
  bio: optionalText(1000),
});
export type DoctorInput = z.infer<typeof doctorSchema>;
