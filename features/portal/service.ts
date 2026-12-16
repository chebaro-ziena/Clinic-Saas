import "server-only";
import {
  ACTIVE_STATUSES,
  checkTransition,
} from "@/features/appointments/status";
import {
  BookingNotAllowedError,
  loadSlots,
  NOT_ACCEPTING_BOOKINGS,
} from "@/features/booking/service";
import { accessFromBilling, loadClinicBilling } from "@/lib/billing/service";
import { isOverlapViolation, SlotUnavailableError } from "@/lib/db/errors";
import { runIdempotent } from "@/lib/db/idempotency";
import {
  notDeleted,
  toClinicId,
  withSystem,
  withTenant,
  type ClinicId,
} from "@/lib/db/tenant";
import type { AppointmentStatus } from "@/lib/generated/prisma/enums";
import { canPatientChange } from "@/lib/scheduling/patient-policy";
import { utcToZonedLocal } from "@/lib/scheduling/timezone";

type PortalUser = { id: string; email: string };

/**
 * Links the signed-in user to their patient records in every clinic, by the
 * email they booked with (Auth.js verified it: magic link or Google). Records
 * already linked to another account are left alone. Cross-clinic, so system
 * scope; the audit log records the user as the actor.
 */
export const linkPatientRecords = (user: PortalUser) =>
  withSystem(
    (tx) => tx.$executeRaw`
      UPDATE "Patient" SET "userId" = ${user.id}, "updatedAt" = now()
      WHERE lower("email") = lower(${user.email})
        AND "userId" IS NULL AND "deletedAt" IS NULL`,
    { userId: user.id },
  );

export type PortalAppointment = {
  id: string;
  clinicId: ClinicId;
  clinic: {
    name: string;
    slug: string;
    timezone: string;
    phone: string | null;
  };
  service: { name: string };
  doctor: { name: string };
  startsAt: Date;
  endsAt: Date;
  status: AppointmentStatus;
  /** Active and far enough ahead to cancel or reschedule online. */
  canChange: boolean;
};

const PORTAL_LIMIT = 100;

const isActive = (status: AppointmentStatus) =>
  ACTIVE_STATUSES.some((active) => active === status);

/**
 * The user's appointments in every clinic, newest first. Cross-clinic by the
 * user's own patient records, so system scope; relations are joined in memory
 * (one connection, sequential queries).
 */
export const listPortalAppointments = (userId: string, now = new Date()) =>
  withSystem(async (tx): Promise<PortalAppointment[]> => {
    const patients = await tx.patient.findMany({
      where: { userId, ...notDeleted },
      select: { id: true },
    });
    if (patients.length === 0) return [];
    const appointments = await tx.appointment.findMany({
      where: {
        patientId: { in: patients.map((patient) => patient.id) },
        ...notDeleted,
      },
      orderBy: { startsAt: "desc" },
      take: PORTAL_LIMIT,
      select: {
        id: true,
        clinicId: true,
        serviceId: true,
        doctorId: true,
        startsAt: true,
        endsAt: true,
        status: true,
      },
    });
    const ids = (key: "clinicId" | "serviceId" | "doctorId") => [
      ...new Set(appointments.map((item) => item[key])),
    ];
    const clinics = await tx.clinic.findMany({
      where: { id: { in: ids("clinicId") } },
      select: { id: true, name: true, slug: true, timezone: true, phone: true },
    });
    const services = await tx.service.findMany({
      where: { id: { in: ids("serviceId") } },
      select: { id: true, name: true },
    });
    const doctors = await tx.doctor.findMany({
      where: { id: { in: ids("doctorId") } },
      select: { id: true, name: true },
    });
    const byId = <T extends { id: string }>(rows: T[]) =>
      new Map(rows.map((row) => [row.id, row]));
    const clinicById = byId(clinics);
    const serviceById = byId(services);
    const doctorById = byId(doctors);

    return appointments.flatMap((item) => {
      const clinic = clinicById.get(item.clinicId);
      const service = serviceById.get(item.serviceId);
      const doctor = doctorById.get(item.doctorId);
      if (!clinic || !service || !doctor) return [];
      return [
        {
          id: item.id,
          clinicId: toClinicId(item.clinicId),
          clinic,
          service: { name: service.name },
          doctor: { name: doctor.name },
          startsAt: item.startsAt,
          endsAt: item.endsAt,
          status: item.status,
          canChange:
            isActive(item.status) && canPatientChange(item.startsAt, now),
        },
      ];
    });
  });

/**
 * One of the user's own appointments (the patient record must be linked to
 * them), or null. This is the ownership check for every portal action.
 */
export const getOwnedAppointment = (userId: string, appointmentId: string) =>
  withSystem(async (tx) => {
    const appointment = await tx.appointment.findFirst({
      where: {
        id: appointmentId,
        ...notDeleted,
        patient: { userId, deletedAt: null },
      },
      select: {
        id: true,
        clinicId: true,
        serviceId: true,
        doctorId: true,
        startsAt: true,
        status: true,
      },
    });
    if (!appointment) return null;
    const clinic = await tx.clinic.findFirstOrThrow({
      where: { id: appointment.clinicId },
      select: { name: true, slug: true, timezone: true },
    });
    const service = await tx.service.findFirstOrThrow({
      where: { id: appointment.serviceId },
      select: { name: true, durationMinutes: true },
    });
    const doctor = await tx.doctor.findFirstOrThrow({
      where: { id: appointment.doctorId },
      select: { name: true },
    });
    return {
      ...appointment,
      clinicId: toClinicId(appointment.clinicId),
      clinic,
      service,
      doctor,
    };
  });

export const TOO_LATE_MESSAGE =
  "It's less than 24 hours until this appointment. Please call the clinic to change it.";
const CONFLICT_MESSAGE =
  "This appointment was just changed. Reload the page and try again.";

export type PatientChangeResult =
  | { ok: true; clinicId: ClinicId }
  | { ok: false; reason: "not_found" | "not_allowed"; message: string };

const NOT_FOUND = {
  ok: false,
  reason: "not_found",
  message: "This appointment no longer exists.",
} as const;

/**
 * Patient cancels their own appointment. Same rules as staff (rule 19:
 * `checkTransition`, optimistic `from`), plus the 24-hour notice.
 */
export const cancelAsPatient = async (
  user: PortalUser,
  { appointmentId, from }: { appointmentId: string; from: AppointmentStatus },
  now = new Date(),
): Promise<PatientChangeResult> => {
  const owned = await getOwnedAppointment(user.id, appointmentId);
  if (!owned) return NOT_FOUND;
  const { clinicId } = owned;

  return withTenant({ clinicId, userId: user.id }, async (tx) => {
    const appointment = await tx.appointment.findFirst({
      where: { id: appointmentId, clinicId, ...notDeleted },
      select: { status: true, startsAt: true },
    });
    if (!appointment) return NOT_FOUND;
    if (appointment.status !== from) {
      return { ok: false, reason: "not_allowed", message: CONFLICT_MESSAGE };
    }
    const check = checkTransition(from, "CANCELLED", {
      startsAt: appointment.startsAt,
      now,
    });
    if (!check.allowed) {
      return { ok: false, reason: "not_allowed", message: check.reason };
    }
    if (!canPatientChange(appointment.startsAt, now)) {
      return { ok: false, reason: "not_allowed", message: TOO_LATE_MESSAGE };
    }
    const { count } = await tx.appointment.updateMany({
      where: { id: appointmentId, clinicId, status: from, ...notDeleted },
      data: { status: "CANCELLED" },
    });
    return count === 1
      ? { ok: true, clinicId }
      : { ok: false, reason: "not_allowed", message: CONFLICT_MESSAGE };
  });
};

export type RescheduleResult = {
  clinicId: ClinicId;
  appointmentId: string;
  previousStartsAt: string;
};

/**
 * Moves the patient's appointment to a new time with the same doctor and
 * service, atomically: the old one is cancelled and the new one created in one
 * transaction, so a failed move leaves the original untouched. Exactly once per
 * idempotency key (rule 5). The new slot is checked like a new booking, with
 * the old slot already freed, and the overlap constraint is the final guard.
 */
export const rescheduleAsPatient = async (
  user: PortalUser,
  {
    appointmentId,
    startsAt,
    idempotencyKey,
  }: { appointmentId: string; startsAt: Date; idempotencyKey: string },
  now = new Date(),
): Promise<RescheduleResult> => {
  const owned = await getOwnedAppointment(user.id, appointmentId);
  if (!owned) throw new BookingNotAllowedError(NOT_FOUND.message);
  const { clinicId, clinic } = owned;

  try {
    return await withTenant({ clinicId, userId: user.id }, (tx) =>
      runIdempotent<RescheduleResult>({
        tx,
        clinicId,
        key: idempotencyKey,
        scope: "booking.reschedule",
        request: { appointmentId, startsAt: startsAt.toISOString() },
        work: async () => {
          if (
            !accessFromBilling(await loadClinicBilling(tx, clinicId), now)
              .active
          ) {
            throw new BookingNotAllowedError(NOT_ACCEPTING_BOOKINGS);
          }
          const old = await tx.appointment.findFirst({
            where: { id: appointmentId, clinicId, ...notDeleted },
            select: {
              status: true,
              startsAt: true,
              serviceId: true,
              doctorId: true,
              patientId: true,
              notes: true,
            },
          });
          if (!old || !isActive(old.status)) {
            throw new BookingNotAllowedError(
              "This appointment can't be moved anymore.",
            );
          }
          if (!canPatientChange(old.startsAt, now)) {
            throw new BookingNotAllowedError(TOO_LATE_MESSAGE);
          }
          if (old.startsAt.getTime() === startsAt.getTime()) {
            throw new BookingNotAllowedError("Pick a different time.");
          }
          const service = await tx.service.findFirst({
            where: { id: old.serviceId, clinicId, active: true, ...notDeleted },
            select: { durationMinutes: true },
          });
          const doctor = await tx.doctor.findFirst({
            where: { id: old.doctorId, clinicId, ...notDeleted },
            select: { id: true },
          });
          if (!service || !doctor) {
            throw new BookingNotAllowedError(
              "This service can't be booked online anymore. Please call the clinic.",
            );
          }

          // Free the old slot first, so the patient can move by less than
          // the appointment's length (the overlap constraint ignores CANCELLED).
          const cancelled = await tx.appointment.updateMany({
            where: {
              id: appointmentId,
              clinicId,
              status: old.status,
              ...notDeleted,
            },
            data: { status: "CANCELLED" },
          });
          if (cancelled.count !== 1)
            throw new BookingNotAllowedError(CONFLICT_MESSAGE);

          const slots = await loadSlots(tx, {
            clinicId,
            timeZone: clinic.timezone,
            doctorId: doctor.id,
            durationMinutes: service.durationMinutes,
            date: utcToZonedLocal(startsAt, clinic.timezone).slice(0, 10),
            now,
          });
          if (!slots.some((slot) => slot.getTime() === startsAt.getTime())) {
            throw new SlotUnavailableError();
          }
          const created = await tx.appointment.create({
            data: {
              clinicId,
              doctorId: doctor.id,
              serviceId: old.serviceId,
              patientId: old.patientId,
              startsAt,
              endsAt: new Date(
                startsAt.getTime() + service.durationMinutes * 60_000,
              ),
              status: "CONFIRMED",
              notes: old.notes,
              idempotencyKey,
            },
            select: { id: true },
          });
          return {
            clinicId,
            appointmentId: created.id,
            previousStartsAt: old.startsAt.toISOString(),
          };
        },
      }),
    );
  } catch (error) {
    if (isOverlapViolation(error)) throw new SlotUnavailableError();
    throw error;
  }
};
