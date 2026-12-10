import "server-only";
import { db } from "@/lib/db/client";

export type ClinicId = string & { readonly __brand: "ClinicId" };

export const toClinicId = (id: string): ClinicId => {
  if (!id) throw new Error("clinicId is required");
  return id as ClinicId;
};

/**
 * Tenant-scoped data access. Every query on clinic-owned data must go through
 * here so that `clinicId` is always part of the filter.
 */
export const tenantDb = (clinicId: ClinicId) => ({
  clinicId,
  services: {
    list: () =>
      db.service.findMany({ where: { clinicId }, orderBy: { name: "asc" } }),
  },
  doctors: {
    list: () =>
      db.doctor.findMany({ where: { clinicId }, orderBy: { name: "asc" } }),
  },
  appointments: {
    between: (from: Date, to: Date) =>
      db.appointment.findMany({
        where: { clinicId, startsAt: { gte: from, lt: to } },
        orderBy: { startsAt: "asc" },
      }),
  },
});
