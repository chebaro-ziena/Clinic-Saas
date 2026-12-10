import { z } from "zod";
import { isValidTimeZone } from "@/lib/scheduling/timezone";

const RESERVED_SLUGS = new Set([
  "admin",
  "api",
  "app",
  "dashboard",
  "portal",
  "sign-in",
  "settings",
  "www",
]);

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => (value === "" ? undefined : value))
    .optional();

export const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "At least 3 characters.")
  .max(40, "At most 40 characters.")
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    "Use lowercase letters, numbers and dashes.",
  )
  .refine((slug) => !RESERVED_SLUGS.has(slug), "This address is reserved.");

export const timeZoneSchema = z
  .string()
  .refine(isValidTimeZone, "Choose a valid timezone.");

export const onboardingSchema = z.object({
  clinicName: z.string().trim().min(2, "At least 2 characters.").max(100),
  slug: slugSchema,
  timezone: timeZoneSchema,
  phone: optionalText(30),
  address: optionalText(200),
  doctorName: z.string().trim().min(2, "At least 2 characters.").max(100),
  specialty: optionalText(100),
});
export type OnboardingInput = z.infer<typeof onboardingSchema>;

const languagesSchema = z
  .string()
  .transform((value) =>
    value
      .split(",")
      .map((language) => language.trim())
      .filter(Boolean),
  )
  .pipe(z.array(z.string().min(2).max(10)).max(20));

export const clinicSettingsSchema = z.object({
  name: z.string().trim().min(2, "At least 2 characters.").max(100),
  slug: slugSchema,
  timezone: timeZoneSchema,
  phone: optionalText(30),
  address: optionalText(200),
  description: optionalText(2000),
  website: z
    .union([z.literal(""), z.url("Enter a full URL, e.g. https://example.com")])
    .transform((value) => (value === "" ? undefined : value)),
  languages: languagesSchema,
});
export type ClinicSettingsInput = z.infer<typeof clinicSettingsSchema>;

/** Turns a clinic name into a URL slug suggestion. */
export const suggestSlug = (name: string): string =>
  name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
