import "server-only";
import { ACTIVE_STATUSES } from "@/features/appointments/status";
import {
  countDoctors,
  lockClinicForLimits,
  type PlanLimits,
} from "@/lib/billing/limits";
import { db } from "@/lib/db/client";
import { notDeleted, withTenant, type ClinicId } from "@/lib/db/tenant";
import type { DoctorInput } from "./schemas";

type TenantActor = { clinicId: ClinicId; userId: string };

export type DoctorListItem = {
  id: string;
  name: string;
  specialty: string | null;
  bio: string | null;
  /** Signed-in account linked to this profile (a team member), if any. */
  account: { email: string; name: string | null } | null;
  upcomingCount: number;
};

/** Active doctor profiles, by name. */
export const listDoctors = (clinicId: ClinicId) =>
  withTenant({ clinicId }, (tx) =>
    tx.doctor.findMany({
      where: { clinicId, ...notDeleted },
      orderBy: [{ name: "asc" }, { createdAt: "asc" }],
      select: { id: true, name: true, specialty: true, userId: true },
    }),
  );

/** Doctors with their linked account and upcoming appointment count. */
export const listDoctorsWithStats = async (
  clinicId: ClinicId,
  now = new Date(),
): Promise<DoctorListItem[]> => {
  const { doctors, upcoming } = await withTenant({ clinicId }, async (tx) => {
    const doctors = await tx.doctor.findMany({
      where: { clinicId, ...notDeleted },
      orderBy: [{ name: "asc" }, { createdAt: "asc" }],
      select: {
        id: true,
        name: true,
        specialty: true,
        bio: true,
        userId: true,
      },
    });
    const upcoming = await tx.appointment.groupBy({
      by: ["doctorId"],
      where: {
        clinicId,
        status: { in: [...ACTIVE_STATUSES] },
        startsAt: { gte: now },
        ...notDeleted,
      },
      _count: { _all: true },
    });
    return { doctors, upcoming };
  });
  const userIds = doctors.flatMap((doctor) =>
    doctor.userId ? [doctor.userId] : [],
  );
  // User is an Auth.js table (not tenant-scoped).
  const users = await db.user.findMany({
    where: { id: { in: userIds } },
    select: { id: true, email: true, name: true },
  });
  const userById = new Map(users.map((user) => [user.id, user]));
  const countByDoctor = new Map(
    upcoming.map((row) => [row.doctorId, row._count._all]),
  );
  return doctors.map(({ userId, ...doctor }) => {
    const user = userId ? userById.get(userId) : undefined;
    return {
      ...doctor,
      account: user ? { email: user.email, name: user.name } : null,
      upcomingCount: countByDoctor.get(doctor.id) ?? 0,
    };
  });
};

/**
 * A new profile has no working hours, so it is not bookable until someone sets
 * them on the Availability page.
 */
export type CreateDoctorResult =
  { ok: true; id: string } | { ok: false; reason: "doctor_limit" };

/** Also enforces the plan's doctor limit (`limits` from the clinic's billing). */
export const createDoctor = (
  { clinicId, userId }: TenantActor,
  input: DoctorInput,
  limits: Pick<PlanLimits, "maxDoctors">,
) =>
  withTenant({ clinicId, userId }, async (tx): Promise<CreateDoctorResult> => {
    await lockClinicForLimits(tx, clinicId);
    if ((await countDoctors(tx, clinicId)) >= limits.maxDoctors) {
      return { ok: false, reason: "doctor_limit" };
    }
    const doctor = await tx.doctor.create({
      data: { clinicId, ...input },
      select: { id: true },
    });
    return { ok: true, id: doctor.id };
  });

export const updateDoctor = async (
  { clinicId, userId }: TenantActor,
  doctorId: string,
  input: DoctorInput,
) => {
  const { count } = await withTenant({ clinicId, userId }, (tx) =>
    tx.doctor.updateMany({
      where: { id: doctorId, clinicId, ...notDeleted },
      data: input,
    }),
  );
  return count === 1;
};

export type RemoveDoctorResult =
  | { ok: true }
  | { ok: false; reason: "not_found" | "last_doctor" }
  | { ok: false; reason: "has_upcoming"; count: number };

/**
 * Soft-deletes a doctor profile. Refused while it still has upcoming active
 * appointments (cancel or reassign them first) or when it is the last one.
 * Past appointments keep pointing at the profile.
 */
export const removeDoctor = (
  { clinicId, userId }: TenantActor,
  doctorId: string,
  now = new Date(),
): Promise<RemoveDoctorResult> =>
  withTenant({ clinicId, userId }, async (tx) => {
    const doctor = await tx.doctor.findFirst({
      where: { id: doctorId, clinicId, ...notDeleted },
      select: { id: true },
    });
    if (!doctor) return { ok: false, reason: "not_found" };

    const remaining = await tx.doctor.count({
      where: { clinicId, id: { not: doctorId }, ...notDeleted },
    });
    if (remaining === 0) return { ok: false, reason: "last_doctor" };

    const upcoming = await tx.appointment.count({
      where: {
        clinicId,
        doctorId,
        status: { in: [...ACTIVE_STATUSES] },
        startsAt: { gte: now },
        ...notDeleted,
      },
    });
    if (upcoming > 0) {
      return { ok: false, reason: "has_upcoming", count: upcoming };
    }

    await tx.doctor.update({
      where: { id: doctorId },
      data: { deletedAt: now },
    });
    return { ok: true };
  });
