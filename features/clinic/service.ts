import "server-only";
import { isUniqueViolation } from "@/lib/db/errors";
import {
  notDeleted,
  withSystem,
  withTenant,
  type ClinicId,
} from "@/lib/db/tenant";
import type { Prisma } from "@/lib/generated/prisma/client";
import {
  defaultSchedule,
  scheduleToRules,
} from "@/lib/scheduling/availability";
import { clinicDetailsSchema } from "@/lib/validation/clinic";
import type { ClinicSettingsInput, OnboardingInput } from "./schemas";

export class SlugTakenError extends Error {
  constructor() {
    super("This address is already taken.");
    this.name = "SlugTakenError";
  }
}

const rethrowSlugConflict = (error: unknown): never => {
  if (isUniqueViolation(error)) throw new SlugTakenError();
  throw error;
};

/**
 * Onboarding: creates the clinic, the owner's membership and doctor profile, and
 * a default weekly schedule in one transaction. System scope is needed because
 * the clinic does not exist yet.
 */
export const createClinicForUser = (userId: string, input: OnboardingInput) =>
  withSystem(
    async (tx) => {
      const clinic = await tx.clinic.create({
        data: {
          name: input.clinicName,
          slug: input.slug,
          timezone: input.timezone,
          phone: input.phone,
          address: input.address,
        },
        select: { id: true, slug: true },
      });
      await tx.membership.create({
        data: { userId, clinicId: clinic.id, role: "OWNER" },
      });
      const doctor = await tx.doctor.create({
        data: {
          clinicId: clinic.id,
          userId,
          name: input.doctorName,
          specialty: input.specialty,
        },
        select: { id: true },
      });
      await tx.availabilityRule.createMany({
        data: scheduleToRules(defaultSchedule()).map((rule) => ({
          ...rule,
          clinicId: clinic.id,
          doctorId: doctor.id,
        })),
      });
      await tx.user.update({
        where: { id: userId },
        data: { role: "DOCTOR", name: input.doctorName },
      });
      return clinic;
    },
    { userId },
  ).catch(rethrowSlugConflict);

export const getClinicSettings = (clinicId: ClinicId) =>
  withTenant({ clinicId }, (tx) =>
    tx.clinic.findFirstOrThrow({ where: { id: clinicId, ...notDeleted } }),
  );

export const updateClinicSettings = (
  { clinicId, userId }: { clinicId: ClinicId; userId: string },
  input: ClinicSettingsInput,
) =>
  withTenant({ clinicId, userId }, async (tx) => {
    const current = await tx.clinic.findFirstOrThrow({
      where: { id: clinicId, ...notDeleted },
      select: { details: true },
    });
    const existing = clinicDetailsSchema.partial().safeParse(current.details);
    const details = clinicDetailsSchema.parse({
      ...(existing.success ? existing.data : {}),
      description: input.description,
      website: input.website,
      languages: input.languages.length > 0 ? input.languages : undefined,
    });
    return tx.clinic.update({
      where: { id: clinicId },
      data: {
        name: input.name,
        slug: input.slug,
        timezone: input.timezone,
        phone: input.phone ?? null,
        address: input.address ?? null,
        details: details as Prisma.InputJsonObject,
      },
      select: { slug: true },
    });
  }).catch(rethrowSlugConflict);

export const getSetupProgress = (clinicId: ClinicId) =>
  withTenant({ clinicId }, async (tx) => {
    const [services, rules] = await Promise.all([
      tx.service.count({ where: { clinicId, active: true, ...notDeleted } }),
      tx.availabilityRule.count({ where: { clinicId } }),
    ]);
    return { services, rules };
  });
