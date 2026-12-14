import "server-only";
import { randomUUID } from "node:crypto";
import { isOverlapViolation, SlotUnavailableError } from "@/lib/db/errors";
import { runIdempotent } from "@/lib/db/idempotency";
import {
  notDeleted,
  toClinicId,
  withSystem,
  withTenant,
  type ClinicId,
  type TxClient,
} from "@/lib/db/tenant";
import {
  rulesToSchedule,
  scheduleToRules,
} from "@/lib/scheduling/availability";
import {
  addLocalDays,
  generateSlots,
  localDateSpanToUtc,
  localToday,
  type LocalDate,
} from "@/lib/scheduling/slots";
import { utcToZonedLocal } from "@/lib/scheduling/timezone";
import {
  BOOKING_WINDOW_DAYS,
  MIN_NOTICE_MINUTES,
  type BookingInput,
} from "./schemas";

export type PublicClinic = {
  id: ClinicId;
  name: string;
  slug: string;
  timezone: string;
  address: string | null;
  phone: string | null;
  doctor: { id: string; name: string; specialty: string | null };
  services: {
    id: string;
    name: string;
    description: string | null;
    durationMinutes: number;
    priceCents: number;
  }[];
};

export class BookingNotAllowedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BookingNotAllowedError";
  }
}

const ACTIVE_STATUSES = ["PENDING", "CONFIRMED"] as const;

/**
 * Public booking page data. The slug lookup crosses tenants (system scope);
 * everything after it runs tenant-scoped.
 */
export const getPublicClinic = async (
  slug: string,
): Promise<PublicClinic | null> => {
  const found = await withSystem((tx) =>
    tx.clinic.findFirst({
      where: { slug, ...notDeleted },
      select: { id: true },
    }),
  );
  if (!found) return null;
  const clinicId = toClinicId(found.id);

  return withTenant({ clinicId }, async (tx) => {
    const clinic = await tx.clinic.findFirstOrThrow({
      where: { id: clinicId },
      select: {
        name: true,
        slug: true,
        timezone: true,
        address: true,
        phone: true,
      },
    });
    // One doctor per clinic until Phase 6.
    const doctor = await tx.doctor.findFirst({
      where: { clinicId, ...notDeleted },
      orderBy: { createdAt: "asc" },
      select: { id: true, name: true, specialty: true },
    });
    if (!doctor) return null;
    const services = await tx.service.findMany({
      where: { clinicId, active: true, ...notDeleted },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        description: true,
        durationMinutes: true,
        priceCents: true,
      },
    });
    return { id: clinicId, ...clinic, doctor, services };
  });
};

/** First and last bookable local dates. */
export const bookingWindow = (timeZone: string, now = new Date()) => {
  const first = localToday(now, timeZone);
  return { first, last: addLocalDays(first, BOOKING_WINDOW_DAYS - 1) };
};

type SlotRequest = {
  clinicId: ClinicId;
  timeZone: string;
  doctorId: string;
  durationMinutes: number;
  date: LocalDate;
  now: Date;
};

const loadSlots = async (
  tx: TxClient,
  { clinicId, timeZone, doctorId, durationMinutes, date, now }: SlotRequest,
): Promise<Date[]> => {
  const range = bookingWindow(timeZone, now);
  if (date < range.first || date > range.last) return [];

  const span = localDateSpanToUtc(date, date, timeZone);
  const overlapsSpan = {
    startsAt: { lt: span.endsAt },
    endsAt: { gt: span.startsAt },
  };
  // Sequential on purpose: one transaction is one connection.
  const rules = await tx.availabilityRule.findMany({
    where: { clinicId, doctorId },
    select: { weekday: true, startMinute: true, endMinute: true },
  });
  const timeOff = await tx.timeOff.findMany({
    where: { clinicId, doctorId, ...overlapsSpan },
    select: { startsAt: true, endsAt: true },
  });
  const appointments = await tx.appointment.findMany({
    where: {
      clinicId,
      doctorId,
      status: { in: [...ACTIVE_STATUSES] },
      ...notDeleted,
      ...overlapsSpan,
    },
    select: { startsAt: true, endsAt: true },
  });

  return generateSlots({
    timeZone,
    rules: scheduleToRules(rulesToSchedule(rules)),
    blocked: [...timeOff, ...appointments],
    durationMinutes,
    fromDate: date,
    toDate: date,
    now,
    minNoticeMinutes: MIN_NOTICE_MINUTES,
  });
};

export const getAvailableSlots = (request: SlotRequest) =>
  withTenant({ clinicId: request.clinicId }, (tx) => loadSlots(tx, request));

/** Finds the patient by email (case-insensitive) or creates one, race-safe. */
const findOrCreatePatient = async (
  tx: TxClient,
  clinicId: ClinicId,
  input: Pick<BookingInput, "name" | "email" | "phone">,
): Promise<string> => {
  // ON CONFLICT on the partial unique index waits for a concurrent insert of
  // the same email instead of aborting the transaction.
  await tx.$executeRaw`
    INSERT INTO "Patient" ("id", "clinicId", "name", "email", "phone", "updatedAt")
    VALUES (${`c${randomUUID().replaceAll("-", "")}`}, ${clinicId}, ${input.name}, ${input.email}, ${input.phone}, now())
    ON CONFLICT ("clinicId", lower("email")) WHERE "deletedAt" IS NULL DO NOTHING`;
  const patient = await tx.patient.findFirstOrThrow({
    where: {
      clinicId,
      email: { equals: input.email, mode: "insensitive" },
      ...notDeleted,
    },
    select: { id: true },
  });
  return patient.id;
};

export type BookingResult = { appointmentId: string };

/**
 * Books a slot exactly once per idempotency key. The slot is re-checked
 * against availability inside the transaction, and the
 * `Appointment_no_overlap` constraint is the final guard against races.
 * `onCreated` runs only when this call created the appointment (not on replay).
 */
export const bookAppointment = async (
  clinic: Pick<PublicClinic, "id" | "timezone" | "doctor">,
  input: BookingInput,
  now = new Date(),
): Promise<BookingResult & { created: boolean }> => {
  const clinicId = clinic.id;
  let created = false;
  try {
    const result = await withTenant({ clinicId }, (tx) =>
      runIdempotent<BookingResult>({
        tx,
        clinicId,
        key: input.idempotencyKey,
        scope: "booking.create",
        request: { ...input, startsAt: input.startsAt.toISOString() },
        work: async () => {
          const service = await tx.service.findFirst({
            where: {
              id: input.serviceId,
              clinicId,
              active: true,
              ...notDeleted,
            },
            select: { id: true, durationMinutes: true },
          });
          if (!service) {
            throw new BookingNotAllowedError(
              "This service is no longer available.",
            );
          }
          const date = utcToZonedLocal(input.startsAt, clinic.timezone).slice(
            0,
            10,
          );
          const slots = await loadSlots(tx, {
            clinicId,
            timeZone: clinic.timezone,
            doctorId: clinic.doctor.id,
            durationMinutes: service.durationMinutes,
            date,
            now,
          });
          const startMs = input.startsAt.getTime();
          if (!slots.some((slot) => slot.getTime() === startMs)) {
            throw new SlotUnavailableError();
          }

          const patientId = await findOrCreatePatient(tx, clinicId, input);
          const appointment = await tx.appointment.create({
            data: {
              clinicId,
              doctorId: clinic.doctor.id,
              serviceId: service.id,
              patientId,
              startsAt: input.startsAt,
              endsAt: new Date(startMs + service.durationMinutes * 60_000),
              status: "CONFIRMED",
              notes: input.notes,
              idempotencyKey: input.idempotencyKey,
            },
            select: { id: true },
          });
          created = true;
          return { appointmentId: appointment.id };
        },
      }),
    );
    return { ...result, created };
  } catch (error) {
    if (isOverlapViolation(error)) throw new SlotUnavailableError();
    throw error;
  }
};

/**
 * Details for the confirmation page and email. Related rows are loaded one by
 * one: Prisma would otherwise run nested selects in parallel on the single
 * transaction connection, which pg deprecates.
 */
export const getBookingDetails = (clinicId: ClinicId, appointmentId: string) =>
  withTenant({ clinicId }, async (tx) => {
    const appointment = await tx.appointment.findFirst({
      where: { id: appointmentId, clinicId, ...notDeleted },
      select: {
        id: true,
        startsAt: true,
        endsAt: true,
        status: true,
        serviceId: true,
        doctorId: true,
        patientId: true,
      },
    });
    if (!appointment) return null;
    const { serviceId, doctorId, patientId, ...rest } = appointment;
    const service = await tx.service.findFirstOrThrow({
      where: { id: serviceId, clinicId },
      select: { name: true, durationMinutes: true },
    });
    const doctor = await tx.doctor.findFirstOrThrow({
      where: { id: doctorId, clinicId },
      select: { name: true },
    });
    const patient = await tx.patient.findFirstOrThrow({
      where: { id: patientId, clinicId },
      select: { name: true, email: true },
    });
    return { ...rest, service, doctor, patient };
  });
