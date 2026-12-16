import "server-only";
import { randomUUID } from "node:crypto";
import { ACTIVE_STATUSES } from "@/features/appointments/status";
import { resolveAccess } from "@/lib/billing/access";
import { planForPrice } from "@/lib/billing/plans";
import { accessFromBilling, loadClinicBilling } from "@/lib/billing/service";
import { db } from "@/lib/db/client";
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

export type PublicDoctor = {
  id: string;
  name: string;
  specialty: string | null;
};

export type PublicClinic = {
  id: ClinicId;
  name: string;
  slug: string;
  timezone: string;
  address: string | null;
  phone: string | null;
  /** False when the clinic has no active subscription or trial (rule 6). */
  acceptingBookings: boolean;
  /** Bookable doctors (not removed), by name. */
  doctors: PublicDoctor[];
  services: {
    id: string;
    name: string;
    description: string | null;
    durationMinutes: number;
    priceCents: number;
  }[];
};

export const NOT_ACCEPTING_BOOKINGS =
  "This clinic isn't taking online bookings right now.";

export class BookingNotAllowedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BookingNotAllowedError";
  }
}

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
    const { active } = accessFromBilling(await loadClinicBilling(tx, clinicId));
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
    const doctors = await tx.doctor.findMany({
      where: { clinicId, ...notDeleted },
      orderBy: [{ name: "asc" }, { createdAt: "asc" }],
      select: { id: true, name: true, specialty: true },
    });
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
    return {
      id: clinicId,
      ...clinic,
      acceptingBookings: active,
      doctors,
      services,
    };
  });
};

export type BookableClinic = { slug: string; updatedAt: Date };

/**
 * Clinics whose public booking page is worth indexing: not deleted and taking
 * bookings (trial or live subscription, rule 6). System scope: crosses tenants
 * and returns only public fields.
 */
export const listBookableClinics = (
  now = new Date(),
): Promise<BookableClinic[]> =>
  withSystem(async (tx) => {
    const clinics = await tx.clinic.findMany({
      where: notDeleted,
      orderBy: { slug: "asc" },
      select: {
        slug: true,
        updatedAt: true,
        trialEndsAt: true,
        subscription: {
          select: {
            status: true,
            stripePriceId: true,
            currentPeriodEnd: true,
            cancelAtPeriodEnd: true,
          },
        },
      },
    });
    return clinics
      .filter(
        ({ trialEndsAt, subscription }) =>
          resolveAccess(
            {
              trialEndsAt,
              subscription: subscription && {
                status: subscription.status,
                priceId: subscription.stripePriceId,
                currentPeriodEnd: subscription.currentPeriodEnd,
                cancelAtPeriodEnd: subscription.cancelAtPeriodEnd,
              },
            },
            now,
            planForPrice,
          ).active,
      )
      .map(({ slug, updatedAt }) => ({ slug, updatedAt }));
  });

/** First and last bookable local dates. */
export const bookingWindow = (timeZone: string, now = new Date()) => {
  const first = localToday(now, timeZone);
  return { first, last: addLocalDays(first, BOOKING_WINDOW_DAYS - 1) };
};

export type SlotRequest = {
  clinicId: ClinicId;
  timeZone: string;
  doctorId: string;
  durationMinutes: number;
  date: LocalDate;
  now: Date;
};

/** Free slots for one doctor and day, inside the caller's transaction. */
export const loadSlots = async (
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
 * `created` is true only when this call created the appointment (not on replay).
 * Pass `actorUserId` when a staff member books, so the audit log records them.
 */
export const bookAppointment = async (
  clinic: Pick<PublicClinic, "id" | "timezone">,
  input: BookingInput,
  { now = new Date(), actorUserId }: { now?: Date; actorUserId?: string } = {},
): Promise<BookingResult & { created: boolean }> => {
  const clinicId = clinic.id;
  let created = false;
  try {
    const result = await withTenant(
      { clinicId, userId: actorUserId },
      async (tx) => {
        // Re-checked here, not only on the page: a lapsed clinic takes no bookings.
        const billing = await loadClinicBilling(tx, clinicId);
        if (!accessFromBilling(billing, now).active) {
          throw new BookingNotAllowedError(NOT_ACCEPTING_BOOKINGS);
        }
        return runIdempotent<BookingResult>({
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
            const doctor = await tx.doctor.findFirst({
              where: { id: input.doctorId, clinicId, ...notDeleted },
              select: { id: true },
            });
            if (!doctor) {
              throw new BookingNotAllowedError(
                "This doctor is no longer taking bookings.",
              );
            }
            const date = utcToZonedLocal(input.startsAt, clinic.timezone).slice(
              0,
              10,
            );
            const slots = await loadSlots(tx, {
              clinicId,
              timeZone: clinic.timezone,
              doctorId: doctor.id,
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
                doctorId: doctor.id,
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
        });
      },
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
        notes: true,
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
      select: { name: true, email: true, phone: true },
    });
    return { ...rest, service, doctor, patient };
  });

/** Emails of the clinic's owners, for "new booking" notifications. */
export const getClinicNotificationEmails = async (
  clinicId: ClinicId,
): Promise<string[]> => {
  const owners = await withTenant({ clinicId }, (tx) =>
    tx.membership.findMany({
      where: { clinicId, role: "OWNER", ...notDeleted },
      select: { userId: true },
    }),
  );
  // User is an Auth.js table (not tenant-scoped).
  const users = await db.user.findMany({
    where: { id: { in: owners.map((owner) => owner.userId) } },
    select: { email: true },
  });
  return users.flatMap((user) => (user.email ? [user.email] : []));
};
