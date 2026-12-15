import "server-only";
import {
  notDeleted,
  withTenant,
  type ClinicId,
  type TxClient,
} from "@/lib/db/tenant";
import { canManageAppointment, type Actor } from "@/lib/auth/permissions";
import type { AppointmentStatus } from "@/lib/generated/prisma/enums";
import { ACTIVE_STATUSES, checkTransition } from "./status";

type TenantActor = Actor & { clinicId: ClinicId; userId: string };

export type AppointmentListItem = {
  id: string;
  startsAt: Date;
  endsAt: Date;
  status: AppointmentStatus;
  notes: string | null;
  service: { id: string; name: string };
  doctor: { id: string; name: string };
  patient: { id: string; name: string; email: string; phone: string | null };
};

type AppointmentRow = {
  id: string;
  startsAt: Date;
  endsAt: Date;
  status: AppointmentStatus;
  notes: string | null;
  serviceId: string;
  doctorId: string;
  patientId: string;
};

/**
 * Joins services, doctors and patients in memory. Prisma would run nested selects in
 * parallel on the single transaction connection, which pg deprecates.
 */
const attachRelations = async (
  tx: TxClient,
  clinicId: ClinicId,
  rows: AppointmentRow[],
): Promise<AppointmentListItem[]> => {
  if (rows.length === 0) return [];
  const services = await tx.service.findMany({
    where: {
      clinicId,
      id: { in: [...new Set(rows.map((row) => row.serviceId))] },
    },
    select: { id: true, name: true },
  });
  const patients = await tx.patient.findMany({
    where: {
      clinicId,
      id: { in: [...new Set(rows.map((row) => row.patientId))] },
    },
    select: { id: true, name: true, email: true, phone: true },
  });
  const doctors = await tx.doctor.findMany({
    where: {
      clinicId,
      id: { in: [...new Set(rows.map((row) => row.doctorId))] },
    },
    select: { id: true, name: true },
  });
  const serviceById = new Map(services.map((service) => [service.id, service]));
  const doctorById = new Map(doctors.map((doctor) => [doctor.id, doctor]));
  const patientById = new Map(patients.map((patient) => [patient.id, patient]));
  return rows.flatMap(({ serviceId, doctorId, patientId, ...row }) => {
    const service = serviceById.get(serviceId);
    const doctor = doctorById.get(doctorId);
    const patient = patientById.get(patientId);
    return service && doctor && patient
      ? [{ ...row, service, doctor, patient }]
      : [];
  });
};

const ROW_SELECT = {
  id: true,
  startsAt: true,
  endsAt: true,
  status: true,
  notes: true,
  serviceId: true,
  doctorId: true,
  patientId: true,
} as const;

/**
 * Appointments starting in [from, to), oldest first, optionally for one doctor.
 * Cancelled ones are included.
 */
export const listAppointments = (
  clinicId: ClinicId,
  { from, to, doctorId }: { from: Date; to: Date; doctorId?: string },
) =>
  withTenant({ clinicId }, async (tx) => {
    const rows = await tx.appointment.findMany({
      where: {
        clinicId,
        startsAt: { gte: from, lt: to },
        ...(doctorId && { doctorId }),
        ...notDeleted,
      },
      orderBy: { startsAt: "asc" },
      select: ROW_SELECT,
    });
    return attachRelations(tx, clinicId, rows);
  });

/** One patient's appointments, newest first. */
export const listPatientAppointments = (
  clinicId: ClinicId,
  patientId: string,
) =>
  withTenant({ clinicId }, async (tx) => {
    const rows = await tx.appointment.findMany({
      where: { clinicId, patientId, ...notDeleted },
      orderBy: { startsAt: "desc" },
      take: 100,
      select: ROW_SELECT,
    });
    return attachRelations(tx, clinicId, rows);
  });

/** Active appointments in [from, to) plus the next upcoming ones after `now`. */
export const getAgendaSummary = (
  clinicId: ClinicId,
  { from, to, now = new Date() }: { from: Date; to: Date; now?: Date },
) =>
  withTenant({ clinicId }, async (tx) => {
    const todayCount = await tx.appointment.count({
      where: {
        clinicId,
        status: { in: [...ACTIVE_STATUSES] },
        startsAt: { gte: from, lt: to },
        ...notDeleted,
      },
    });
    const upcomingRows = await tx.appointment.findMany({
      where: {
        clinicId,
        status: { in: [...ACTIVE_STATUSES] },
        startsAt: { gte: now },
        ...notDeleted,
      },
      orderBy: { startsAt: "asc" },
      take: 5,
      select: ROW_SELECT,
    });
    return {
      todayCount,
      upcoming: await attachRelations(tx, clinicId, upcomingRows),
    };
  });

export type StatusChange = {
  /** The status the user saw; the change is rejected if it moved on since. */
  from: AppointmentStatus;
  to: AppointmentStatus;
};

const CONFLICT_MESSAGE =
  "Someone else just changed this appointment. Reload and try again.";

export type StatusChangeResult =
  | { ok: true }
  | { ok: false; reason: "not_found" }
  | { ok: false; reason: "forbidden"; message: string }
  | { ok: false; reason: "conflict"; message: string }
  | { ok: false; reason: "not_allowed"; message: string };

/**
 * Changes an appointment's status if the transition is allowed (optimistic
 * concurrency): it only applies when the status is still `from`, the one the
 * user saw. Two staff members acting on the same stale screen can't both win,
 * and nobody silently overrides a change they never saw.
 */
export const setAppointmentStatus = (
  { clinicId, userId, role, doctorId }: TenantActor,
  appointmentId: string,
  { from, to }: StatusChange,
  now = new Date(),
): Promise<StatusChangeResult> =>
  withTenant({ clinicId, userId }, async (tx) => {
    const appointment = await tx.appointment.findFirst({
      where: { id: appointmentId, clinicId, ...notDeleted },
      select: { status: true, startsAt: true, doctorId: true },
    });
    if (!appointment) return { ok: false, reason: "not_found" };
    if (!canManageAppointment({ role, doctorId }, appointment.doctorId)) {
      return {
        ok: false,
        reason: "forbidden",
        message: "You can only change your own appointments.",
      };
    }
    if (appointment.status !== from) {
      return { ok: false, reason: "conflict", message: CONFLICT_MESSAGE };
    }

    const check = checkTransition(appointment.status, to, {
      startsAt: appointment.startsAt,
      now,
    });
    if (!check.allowed) {
      return { ok: false, reason: "not_allowed", message: check.reason };
    }

    const { count } = await tx.appointment.updateMany({
      where: {
        id: appointmentId,
        clinicId,
        status: from,
        ...notDeleted,
      },
      data: { status: to },
    });
    return count === 1
      ? { ok: true }
      : { ok: false, reason: "conflict", message: CONFLICT_MESSAGE };
  });
