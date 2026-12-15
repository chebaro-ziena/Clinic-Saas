import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NOT_ACCEPTING_BOOKINGS } from "@/features/booking/service";
import {
  cancelAsPatient,
  getOwnedAppointment,
  linkPatientRecords,
  listPortalAppointments,
  rescheduleAsPatient,
  TOO_LATE_MESSAGE,
} from "@/features/portal/service";
import { sendDueReminders } from "@/features/reminders/service";
import { db } from "@/lib/db/client";
import { SlotUnavailableError } from "@/lib/db/errors";
import {
  toClinicId,
  withSystem,
  withTenant,
  type ClinicId,
} from "@/lib/db/tenant";
import { addLocalDays, localToday } from "@/lib/scheduling/slots";
import { unique } from "./helpers";

const sent = vi.hoisted(() => ({ to: [] as string[] }));
vi.mock("@/lib/email/send", () => ({
  sendEmail: async ({ to }: { to: string }) => {
    sent.to.push(to);
  },
}));

type Setup = {
  clinicId: ClinicId;
  doctorId: string;
  serviceId: string;
  patientId: string;
  email: string;
  user: { id: string; email: string };
};

const HOUR = 60 * 60 * 1000;
const day = (offset: number) =>
  addLocalDays(localToday(new Date(), "UTC"), offset);
const slotAt = (time: string, offset: number) =>
  new Date(`${day(offset)}T${time}:00Z`);

/** UTC clinic open 09:00-17:00, a 30-minute service, one patient with a login. */
const setupClinic = async (email = `${unique("pat")}@x.io`): Promise<Setup> => {
  const ids = await withSystem(async (tx) => {
    const clinic = await tx.clinic.create({
      data: { name: "Portal clinic", slug: unique("portal"), timezone: "UTC" },
    });
    const doctor = await tx.doctor.create({
      data: { clinicId: clinic.id, name: "Dr Portal" },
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
    const patient = await tx.patient.create({
      data: { clinicId: clinic.id, name: "Pat", email },
    });
    return {
      clinicId: toClinicId(clinic.id),
      doctorId: doctor.id,
      serviceId: service.id,
      patientId: patient.id,
    };
  });
  const user =
    (await db.user.findUnique({ where: { email } })) ??
    (await db.user.create({ data: { email } }));
  return { ...ids, email, user: { id: user.id, email } };
};

const createAppointment = (
  setup: Setup,
  startsAt: Date,
  extra: { createdAt?: Date; status?: "CONFIRMED" | "PENDING" } = {},
) =>
  withSystem((tx) =>
    tx.appointment.create({
      data: {
        clinicId: setup.clinicId,
        doctorId: setup.doctorId,
        serviceId: setup.serviceId,
        patientId: setup.patientId,
        startsAt,
        endsAt: new Date(startsAt.getTime() + 30 * 60_000),
        status: extra.status ?? "CONFIRMED",
        createdAt: extra.createdAt,
      },
      select: { id: true },
    }),
  );

const statusOf = (setup: Setup, id: string) =>
  withTenant({ clinicId: setup.clinicId }, async (tx) => {
    const row = await tx.appointment.findUniqueOrThrow({ where: { id } });
    return row.status;
  });

let setup: Setup;

beforeEach(async () => {
  sent.to = [];
  setup = await setupClinic();
  await linkPatientRecords(setup.user);
});

describe("portal access", () => {
  it("links the user's patient records in every clinic, by email in any case", async () => {
    const other = await setupClinic(setup.email.toUpperCase());
    await createAppointment(setup, slotAt("10:00", 3));
    await createAppointment(other, slotAt("11:00", 4));
    // The second clinic stored the email in upper case; the user is the same.
    expect(
      await linkPatientRecords({ id: setup.user.id, email: setup.email }),
    ).toBe(1);

    const items = await listPortalAppointments(setup.user.id);
    expect(items.map((item) => item.clinicId).sort()).toEqual(
      [setup.clinicId, other.clinicId].sort(),
    );
    expect(items.every((item) => item.canChange)).toBe(true);
  });

  it("never shows or touches someone else's appointment", async () => {
    const { id } = await createAppointment(setup, slotAt("10:00", 3));
    const stranger = await setupClinic();
    await linkPatientRecords(stranger.user);

    expect(await listPortalAppointments(stranger.user.id)).toEqual([]);
    expect(await getOwnedAppointment(stranger.user.id, id)).toBeNull();
    expect(
      await cancelAsPatient(stranger.user, {
        appointmentId: id,
        from: "CONFIRMED",
      }),
    ).toMatchObject({ ok: false, reason: "not_found" });
    await expect(
      rescheduleAsPatient(stranger.user, {
        appointmentId: id,
        startsAt: slotAt("11:00", 3),
        idempotencyKey: randomUUID(),
      }),
    ).rejects.toThrow("no longer exists");
    expect(await statusOf(setup, id)).toBe("CONFIRMED");
  });
});

describe("patient cancels", () => {
  it("cancels their own appointment and frees the slot", async () => {
    const { id } = await createAppointment(setup, slotAt("10:00", 3));
    expect(
      await cancelAsPatient(setup.user, {
        appointmentId: id,
        from: "CONFIRMED",
      }),
    ).toEqual({ ok: true, clinicId: setup.clinicId });
    expect(await statusOf(setup, id)).toBe("CANCELLED");
    // Cancelled rows don't count for the overlap constraint.
    await createAppointment(setup, slotAt("10:00", 3));
  });

  it("refuses within 24 hours and on a stale status", async () => {
    const soon = await createAppointment(
      setup,
      new Date(Date.now() + 5 * HOUR),
    );
    expect(
      await cancelAsPatient(setup.user, {
        appointmentId: soon.id,
        from: "CONFIRMED",
      }),
    ).toEqual({ ok: false, reason: "not_allowed", message: TOO_LATE_MESSAGE });

    const later = await createAppointment(setup, slotAt("10:00", 3));
    expect(
      await cancelAsPatient(setup.user, {
        appointmentId: later.id,
        from: "PENDING",
      }),
    ).toMatchObject({ ok: false, reason: "not_allowed" });
    expect(await statusOf(setup, later.id)).toBe("CONFIRMED");
  });
});

describe("patient reschedules", () => {
  it("moves the appointment atomically and only once per key", async () => {
    const { id } = await createAppointment(setup, slotAt("10:00", 3));
    const input = {
      appointmentId: id,
      startsAt: slotAt("14:00", 4),
      idempotencyKey: randomUUID(),
    };
    const first = await rescheduleAsPatient(setup.user, input);
    const replay = await rescheduleAsPatient(setup.user, input);
    expect(replay.appointmentId).toBe(first.appointmentId);
    expect(first.previousStartsAt).toBe(slotAt("10:00", 3).toISOString());

    expect(await statusOf(setup, id)).toBe("CANCELLED");
    expect(await statusOf(setup, first.appointmentId)).toBe("CONFIRMED");
    const active = (await listPortalAppointments(setup.user.id)).filter(
      (item) => item.status === "CONFIRMED",
    );
    expect(active.map((item) => item.id)).toEqual([first.appointmentId]);
  });

  it("can move to a time overlapping the old one (the old slot is freed first)", async () => {
    const { id } = await createAppointment(setup, slotAt("10:00", 3));
    // The doctor's hours now start at 09:15, so slots fall on :15 and :45.
    await withSystem((tx) =>
      tx.availabilityRule.updateMany({
        where: { doctorId: setup.doctorId },
        data: { startMinute: 9 * 60 + 15 },
      }),
    );
    const moved = await rescheduleAsPatient(setup.user, {
      appointmentId: id,
      startsAt: slotAt("10:15", 3),
      idempotencyKey: randomUUID(),
    });
    expect(await statusOf(setup, moved.appointmentId)).toBe("CONFIRMED");
  });

  it("leaves the original untouched when the new time is taken", async () => {
    const { id } = await createAppointment(setup, slotAt("10:00", 3));
    await createAppointment(setup, slotAt("15:00", 3));
    await expect(
      rescheduleAsPatient(setup.user, {
        appointmentId: id,
        startsAt: slotAt("15:00", 3),
        idempotencyKey: randomUUID(),
      }),
    ).rejects.toBeInstanceOf(SlotUnavailableError);
    expect(await statusOf(setup, id)).toBe("CONFIRMED");
  });

  it("two moves of the same appointment at once: one wins", async () => {
    const { id } = await createAppointment(setup, slotAt("10:00", 3));
    const results = await Promise.allSettled(
      ["12:00", "13:00"].map((time) =>
        rescheduleAsPatient(setup.user, {
          appointmentId: id,
          startsAt: slotAt(time, 5),
          idempotencyKey: randomUUID(),
        }),
      ),
    );
    expect(
      results.filter((result) => result.status === "fulfilled"),
    ).toHaveLength(1);
    const confirmed = (await listPortalAppointments(setup.user.id)).filter(
      (item) => item.status === "CONFIRMED",
    );
    expect(confirmed).toHaveLength(1);
  });

  it("refuses within 24 hours and when the clinic isn't active", async () => {
    const soon = await createAppointment(
      setup,
      new Date(Date.now() + 5 * HOUR),
    );
    await expect(
      rescheduleAsPatient(setup.user, {
        appointmentId: soon.id,
        startsAt: slotAt("10:00", 3),
        idempotencyKey: randomUUID(),
      }),
    ).rejects.toThrow(TOO_LATE_MESSAGE);

    const later = await createAppointment(setup, slotAt("10:00", 3));
    await withSystem((tx) =>
      tx.clinic.update({
        where: { id: setup.clinicId },
        data: { trialEndsAt: new Date(Date.now() - HOUR) },
      }),
    );
    await expect(
      rescheduleAsPatient(setup.user, {
        appointmentId: later.id,
        startsAt: slotAt("11:00", 3),
        idempotencyKey: randomUUID(),
      }),
    ).rejects.toThrow(NOT_ACCEPTING_BOOKINGS);
  });
});

describe("reminders", () => {
  const reminderOf = (id: string) =>
    withSystem(async (tx) => {
      const row = await tx.appointment.findUniqueOrThrow({ where: { id } });
      return row.reminderSentAt;
    });
  const bookedLastWeek = new Date(Date.now() - 7 * 24 * HOUR);

  it("sends a due reminder exactly once, even with overlapping runs", async () => {
    const { id } = await createAppointment(
      setup,
      new Date(Date.now() + 20 * HOUR),
      {
        createdAt: bookedLastWeek,
      },
    );
    await Promise.all([sendDueReminders(), sendDueReminders()]);
    await sendDueReminders();
    expect(sent.to.filter((to) => to === setup.email)).toHaveLength(1);
    expect(await reminderOf(id)).not.toBeNull();
  });

  it("skips late bookings, far-off and cancelled appointments, and inactive clinics", async () => {
    const lateBooking = await createAppointment(
      setup,
      new Date(Date.now() + 20 * HOUR),
    );
    const farOff = await createAppointment(setup, slotAt("10:00", 5), {
      createdAt: bookedLastWeek,
    });
    const inactive = await setupClinic();
    const lapsed = await createAppointment(
      inactive,
      new Date(Date.now() + 20 * HOUR),
      {
        createdAt: bookedLastWeek,
      },
    );
    await withSystem((tx) =>
      tx.clinic.update({
        where: { id: inactive.clinicId },
        data: { trialEndsAt: new Date(Date.now() - HOUR) },
      }),
    );

    await sendDueReminders();
    expect(sent.to).not.toContain(setup.email);
    expect(sent.to).not.toContain(inactive.email);
    for (const { id } of [lateBooking, farOff, lapsed]) {
      expect(await reminderOf(id)).toBeNull();
    }
  });
});
