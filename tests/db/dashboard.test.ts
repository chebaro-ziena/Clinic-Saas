import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import {
  getAgendaSummary,
  listAppointments,
  listPatientAppointments,
  setAppointmentStatus,
} from "@/features/appointments/service";
import {
  bookAppointment,
  getClinicNotificationEmails,
  getPublicClinic,
  type PublicClinic,
} from "@/features/booking/service";
import { getPatient, listPatients } from "@/features/patients/service";
import { db } from "@/lib/db/client";
import { withSystem, withTenant, type ClinicId } from "@/lib/db/tenant";
import { addLocalDays, localToday } from "@/lib/scheduling/slots";
import { at, unique } from "./helpers";

type Setup = {
  clinic: PublicClinic;
  clinicId: ClinicId;
  ownerId: string;
  ownerEmail: string;
  doctorId: string;
  serviceId: string;
};

/** UTC clinic open 09:00-17:00 daily, with an owner and a staff member. */
const setupClinic = async (): Promise<Setup> => {
  const slug = unique("dash");
  const ownerEmail = `${unique("owner")}@x.io`;
  const owner = await db.user.create({ data: { email: ownerEmail } });
  const staff = await db.user.create({
    data: { email: `${unique("staff")}@x.io` },
  });
  const serviceId = await withSystem(async (tx) => {
    const clinic = await tx.clinic.create({
      data: { name: "Dash clinic", slug, timezone: "UTC" },
    });
    await tx.membership.createMany({
      data: [
        { clinicId: clinic.id, userId: owner.id, role: "OWNER" },
        { clinicId: clinic.id, userId: staff.id, role: "STAFF" },
      ],
    });
    const doctor = await tx.doctor.create({
      data: { clinicId: clinic.id, userId: owner.id, name: "Dr Dash" },
    });
    await tx.availabilityRule.createMany({
      data: [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({
        clinicId: clinic.id,
        doctorId: doctor.id,
        weekday,
        startMinute: 9 * 60,
        endMinute: 17 * 60,
      })),
    });
    const service = await tx.service.create({
      data: { clinicId: clinic.id, name: "Checkup", durationMinutes: 30 },
    });
    return service.id;
  });
  const clinic = await getPublicClinic(slug);
  const doctorId = clinic?.doctors[0]?.id;
  if (!clinic || !doctorId) throw new Error("fixture clinic not found");
  return {
    clinic,
    doctorId,
    clinicId: clinic.id,
    ownerId: owner.id,
    ownerEmail,
    serviceId,
  };
};

const patientFor = (
  setup: Setup,
  name: string,
  email: string,
  phone?: string,
) =>
  withTenant({ clinicId: setup.clinicId }, (tx) =>
    tx.patient.create({
      data: { clinicId: setup.clinicId, name, email, phone },
      select: { id: true },
    }),
  );

/** Inserts an appointment directly (allows past times, unlike booking). */
const insertAppointment = (
  setup: Setup,
  patientId: string,
  startsAt: Date,
  status: "CONFIRMED" | "CANCELLED" = "CONFIRMED",
) =>
  withTenant({ clinicId: setup.clinicId }, (tx) =>
    tx.appointment.create({
      data: {
        clinicId: setup.clinicId,
        doctorId: setup.doctorId,
        serviceId: setup.serviceId,
        patientId,
        startsAt,
        endsAt: new Date(startsAt.getTime() + 30 * 60_000),
        status,
      },
      select: { id: true },
    }),
  );

const actor = (setup: Setup) => ({
  clinicId: setup.clinicId,
  userId: setup.ownerId,
  role: "OWNER" as const,
  doctorId: setup.doctorId,
});

let setup: Setup;
let other: Setup;
let patientId: string;

beforeAll(async () => {
  setup = await setupClinic();
  other = await setupClinic();
  patientId = (await patientFor(setup, "Pat Dash", `${unique("p")}@x.io`)).id;
});

describe("appointment status changes", () => {
  it("cancels a future appointment and frees the slot", async () => {
    const startsAt = at("2031-01-01T10:00:00");
    const { id } = await insertAppointment(setup, patientId, startsAt);
    expect(
      await setAppointmentStatus(actor(setup), id, {
        from: "CONFIRMED",
        to: "CANCELLED",
      }),
    ).toEqual({
      ok: true,
    });
    await expect(
      insertAppointment(setup, patientId, startsAt),
    ).resolves.toBeDefined();
  });

  it("refuses outcomes for appointments that haven't started", async () => {
    const { id } = await insertAppointment(
      setup,
      patientId,
      at("2031-01-02T10:00:00"),
    );
    const result = await setAppointmentStatus(actor(setup), id, {
      from: "CONFIRMED",
      to: "COMPLETED",
    });
    expect(result).toMatchObject({ ok: false, reason: "not_allowed" });
  });

  it("records outcomes for past appointments, with the actor in the audit log", async () => {
    const { id } = await insertAppointment(
      setup,
      patientId,
      at("2024-01-01T10:00:00"),
    );
    expect(
      await setAppointmentStatus(actor(setup), id, {
        from: "CONFIRMED",
        to: "COMPLETED",
      }),
    ).toEqual({
      ok: true,
    });
    expect(
      await setAppointmentStatus(actor(setup), id, {
        from: "COMPLETED",
        to: "NO_SHOW",
      }),
    ).toEqual({
      ok: true,
    });

    const audit = await withTenant({ clinicId: setup.clinicId }, (tx) =>
      tx.auditLog.findMany({
        where: { tableName: "Appointment", recordId: id, action: "UPDATE" },
        select: { actorUserId: true },
      }),
    );
    expect(audit).toHaveLength(2);
    expect(audit.every((row) => row.actorUserId === setup.ownerId)).toBe(true);
  });

  it("never re-opens a cancelled appointment", async () => {
    const { id } = await insertAppointment(
      setup,
      patientId,
      at("2031-01-03T10:00:00"),
      "CANCELLED",
    );
    const result = await setAppointmentStatus(actor(setup), id, {
      from: "CANCELLED",
      to: "CONFIRMED",
    });
    expect(result).toMatchObject({ ok: false, reason: "not_allowed" });
  });

  it("can't touch another clinic's appointment", async () => {
    const { id } = await insertAppointment(
      setup,
      patientId,
      at("2031-01-04T10:00:00"),
    );
    expect(
      await setAppointmentStatus(actor(other), id, {
        from: "CONFIRMED",
        to: "CANCELLED",
      }),
    ).toEqual({
      ok: false,
      reason: "not_found",
    });
  });

  it("rejects a change based on a stale status", async () => {
    const { id } = await insertAppointment(
      setup,
      patientId,
      at("2024-01-03T10:00:00"),
    );
    await setAppointmentStatus(actor(setup), id, {
      from: "CONFIRMED",
      to: "COMPLETED",
    });
    // A second screen still shows CONFIRMED.
    expect(
      await setAppointmentStatus(actor(setup), id, {
        from: "CONFIRMED",
        to: "NO_SHOW",
      }),
    ).toMatchObject({ ok: false, reason: "conflict" });
  });

  it("applies only one of two simultaneous changes", async () => {
    const { id } = await insertAppointment(
      setup,
      patientId,
      at("2024-01-02T10:00:00"),
    );
    const results = await Promise.all([
      setAppointmentStatus(actor(setup), id, {
        from: "CONFIRMED",
        to: "COMPLETED",
      }),
      setAppointmentStatus(actor(setup), id, {
        from: "CONFIRMED",
        to: "NO_SHOW",
      }),
    ]);
    expect(results.filter((result) => result.ok)).toHaveLength(1);
  });
});

describe("calendar queries", () => {
  it("lists appointments in a range, including cancelled ones, for this clinic only", async () => {
    const own = await setupClinic();
    const pat = await patientFor(own, "Range Pat", `${unique("r")}@x.io`);
    await insertAppointment(own, pat.id, at("2032-05-03T09:00:00"));
    await insertAppointment(
      own,
      pat.id,
      at("2032-05-03T10:00:00"),
      "CANCELLED",
    );
    await insertAppointment(own, pat.id, at("2032-05-04T09:00:00")); // outside

    const items = await listAppointments(own.clinicId, {
      from: at("2032-05-03T00:00:00"),
      to: at("2032-05-04T00:00:00"),
    });
    expect(items.map((item) => item.status)).toEqual([
      "CONFIRMED",
      "CANCELLED",
    ]);
    expect(items[0]?.patient.name).toBe("Range Pat");
    expect(items[0]?.service.name).toBe("Checkup");

    const elsewhere = await listAppointments(other.clinicId, {
      from: at("2032-05-03T00:00:00"),
      to: at("2032-05-04T00:00:00"),
    });
    expect(elsewhere).toEqual([]);
  });

  it("summarises today and the next appointments", async () => {
    const own = await setupClinic();
    const tomorrow = addLocalDays(localToday(new Date(), "UTC"), 1);
    await bookAppointment(own.clinic, {
      serviceId: own.serviceId,
      doctorId: own.doctorId,
      startsAt: new Date(`${tomorrow}T10:00:00Z`),
      name: "Next Pat",
      email: `${unique("n")}@x.io`,
      phone: null,
      notes: null,
      idempotencyKey: randomUUID(),
    });
    const summary = await getAgendaSummary(own.clinicId, {
      from: new Date(`${tomorrow}T00:00:00Z`),
      to: new Date(`${addLocalDays(tomorrow, 1)}T00:00:00Z`),
    });
    expect(summary.todayCount).toBe(1);
    expect(summary.upcoming.map((item) => item.patient.name)).toEqual([
      "Next Pat",
    ]);
  });
});

describe("patients", () => {
  it("searches by name, email or phone, case-insensitively, with visit stats", async () => {
    const own = await setupClinic();
    const tag = unique("zz");
    const amira = await patientFor(
      own,
      `Amira ${tag}`,
      `amira.${tag}@x.io`,
      "+961 70 111",
    );
    await patientFor(own, `Bilal ${tag}`, `bilal.${tag}@x.io`, "+961 71 222");
    await insertAppointment(own, amira.id, at("2024-02-01T09:00:00"));
    await insertAppointment(own, amira.id, at("2031-02-01T09:00:00"));

    const byName = await listPatients(own.clinicId, { query: "AMIRA" });
    expect(byName.items.map((patient) => patient.name)).toEqual([
      `Amira ${tag}`,
    ]);
    expect(byName.items[0]?.appointmentCount).toBe(2);
    expect(byName.items[0]?.latestAppointmentAt?.toISOString()).toBe(
      "2031-02-01T09:00:00.000Z",
    );

    const byEmail = await listPatients(own.clinicId, { query: `bilal.${tag}` });
    expect(byEmail.total).toBe(1);
    const byPhone = await listPatients(own.clinicId, { query: "71 222" });
    expect(byPhone.items.map((patient) => patient.name)).toEqual([
      `Bilal ${tag}`,
    ]);
    const all = await listPatients(own.clinicId);
    expect(all.total).toBe(2);
  });

  it("hides other clinics' patients", async () => {
    expect(await getPatient(other.clinicId, patientId)).toBeNull();
    const result = await listPatients(other.clinicId, { query: "Pat Dash" });
    expect(result.total).toBe(0);
  });

  it("lists a patient's history newest first", async () => {
    const own = await setupClinic();
    const pat = await patientFor(own, "History Pat", `${unique("h")}@x.io`);
    await insertAppointment(own, pat.id, at("2024-03-01T09:00:00"));
    await insertAppointment(own, pat.id, at("2031-03-01T09:00:00"));
    const history = await listPatientAppointments(own.clinicId, pat.id);
    expect(history.map((item) => item.startsAt.toISOString())).toEqual([
      "2031-03-01T09:00:00.000Z",
      "2024-03-01T09:00:00.000Z",
    ]);
  });
});

describe("staff booking and notifications", () => {
  it("records the staff member as the actor of a manual booking", async () => {
    const own = await setupClinic();
    const tomorrow = addLocalDays(localToday(new Date(), "UTC"), 1);
    const { appointmentId } = await bookAppointment(
      own.clinic,
      {
        serviceId: own.serviceId,
        doctorId: own.doctorId,
        startsAt: new Date(`${tomorrow}T11:00:00Z`),
        name: "Walk In",
        email: `${unique("w")}@x.io`,
        phone: null,
        notes: null,
        idempotencyKey: randomUUID(),
      },
      { actorUserId: own.ownerId },
    );
    const audit = await withTenant({ clinicId: own.clinicId }, (tx) =>
      tx.auditLog.findFirst({
        where: {
          tableName: "Appointment",
          recordId: appointmentId,
          action: "INSERT",
        },
        select: { actorUserId: true },
      }),
    );
    expect(audit?.actorUserId).toBe(own.ownerId);
  });

  it("notifies owners only", async () => {
    expect(await getClinicNotificationEmails(setup.clinicId)).toEqual([
      setup.ownerEmail,
    ]);
  });
});
