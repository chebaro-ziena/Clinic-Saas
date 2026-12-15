import "server-only";
import { notDeleted, withTenant, type ClinicId } from "@/lib/db/tenant";
import {
  rulesToSchedule,
  scheduleToRules,
  type WeeklySchedule,
} from "@/lib/scheduling/availability";

type TenantActor = { clinicId: ClinicId; userId: string };

/** The member's own doctor profile, else the clinic's first doctor. */
export const getManagedDoctor = ({ clinicId, userId }: TenantActor) =>
  withTenant({ clinicId }, async (tx) => {
    const own = await tx.doctor.findFirst({
      where: { clinicId, userId, ...notDeleted },
      select: { id: true, name: true },
    });
    return (
      own ??
      tx.doctor.findFirst({
        where: { clinicId, ...notDeleted },
        orderBy: { createdAt: "asc" },
        select: { id: true, name: true },
      })
    );
  });

export const getWeeklySchedule = async (
  clinicId: ClinicId,
  doctorId: string,
) => {
  const rules = await withTenant({ clinicId }, (tx) =>
    tx.availabilityRule.findMany({
      where: { clinicId, doctorId },
      select: { weekday: true, startMinute: true, endMinute: true },
    }),
  );
  return rulesToSchedule(rules);
};

/** Replaces the doctor's whole week atomically. */
export const replaceWeeklySchedule = (
  { clinicId, userId }: TenantActor,
  doctorId: string,
  schedule: WeeklySchedule,
) =>
  withTenant({ clinicId, userId }, async (tx) => {
    await tx.availabilityRule.deleteMany({ where: { clinicId, doctorId } });
    await tx.availabilityRule.createMany({
      data: scheduleToRules(schedule).map((rule) => ({
        ...rule,
        clinicId,
        doctorId,
      })),
    });
  });

export const listUpcomingTimeOff = (
  clinicId: ClinicId,
  doctorId: string,
  now = new Date(),
) =>
  withTenant({ clinicId }, (tx) =>
    tx.timeOff.findMany({
      where: { clinicId, doctorId, endsAt: { gt: now } },
      orderBy: { startsAt: "asc" },
    }),
  );

export const addTimeOff = (
  { clinicId, userId }: TenantActor,
  doctorId: string,
  range: { startsAt: Date; endsAt: Date; reason: string | null },
) =>
  withTenant({ clinicId, userId }, (tx) =>
    tx.timeOff.create({ data: { clinicId, doctorId, ...range } }),
  );

/** Which doctor a time-off entry belongs to (for permission checks). */
export const getTimeOffDoctorId = async (
  clinicId: ClinicId,
  timeOffId: string,
) => {
  const entry = await withTenant({ clinicId }, (tx) =>
    tx.timeOff.findFirst({
      where: { id: timeOffId, clinicId },
      select: { doctorId: true },
    }),
  );
  return entry?.doctorId ?? null;
};

export const removeTimeOff = async (
  { clinicId, userId }: TenantActor,
  timeOffId: string,
) => {
  const { count } = await withTenant({ clinicId, userId }, (tx) =>
    tx.timeOff.deleteMany({ where: { id: timeOffId, clinicId } }),
  );
  return count === 1;
};
