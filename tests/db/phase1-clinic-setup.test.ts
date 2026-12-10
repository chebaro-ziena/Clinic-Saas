import { beforeAll, describe, expect, it } from "vitest";
import {
  addTimeOff,
  getManagedDoctor,
  getWeeklySchedule,
  listUpcomingTimeOff,
  removeTimeOff,
  replaceWeeklySchedule,
} from "@/features/availability/service";
import {
  createClinicForUser,
  getSetupProgress,
  SlugTakenError,
  updateClinicSettings,
} from "@/features/clinic/service";
import {
  createService,
  deleteService,
  listServices,
  setServiceActive,
  updateService,
} from "@/features/services/service";
import { db } from "@/lib/db/client";
import {
  toClinicId,
  withSystem,
  withTenant,
  type ClinicId,
} from "@/lib/db/tenant";
import { defaultSchedule, emptySchedule } from "@/lib/scheduling/availability";
import { unique } from "./helpers";

type Actor = { clinicId: ClinicId; userId: string };

const createUser = () =>
  db.user.create({
    data: { email: `${unique("doc")}@x.io` },
    select: { id: true },
  });

const onboard = async (): Promise<Actor> => {
  const user = await createUser();
  const clinic = await createClinicForUser(user.id, {
    clinicName: "Smile Clinic",
    slug: unique("smile"),
    timezone: "Asia/Beirut",
    doctorName: "Dr Ziena",
    specialty: "Dentist",
    phone: undefined,
    address: undefined,
  });
  return { clinicId: toClinicId(clinic.id), userId: user.id };
};

let owner: Actor;

beforeAll(async () => {
  owner = await onboard();
});

describe("onboarding", () => {
  it("creates clinic, owner membership, doctor, default hours and promotes the user", async () => {
    const state = await withSystem(async (tx) => ({
      membership: await tx.membership.findFirst({
        where: { userId: owner.userId },
      }),
      doctor: await tx.doctor.findFirst({ where: { userId: owner.userId } }),
      user: await tx.user.findUnique({ where: { id: owner.userId } }),
    }));
    expect(state.membership).toMatchObject({
      clinicId: owner.clinicId,
      role: "OWNER",
    });
    expect(state.doctor).toMatchObject({
      clinicId: owner.clinicId,
      name: "Dr Ziena",
    });
    expect(state.user).toMatchObject({ role: "DOCTOR", name: "Dr Ziena" });

    const doctor = await getManagedDoctor(owner);
    expect(await getWeeklySchedule(owner.clinicId, doctor!.id)).toEqual(
      defaultSchedule(),
    );
    expect(await getSetupProgress(owner.clinicId)).toEqual({
      services: 0,
      rules: 5,
    });
  });

  it("rejects a taken slug and leaves nothing behind", async () => {
    const slug = unique("taken");
    const first = await createUser();
    await createClinicForUser(first.id, {
      clinicName: "A",
      slug,
      timezone: "UTC",
      doctorName: "Dr A",
      specialty: undefined,
      phone: undefined,
      address: undefined,
    });
    const second = await createUser();
    await expect(
      createClinicForUser(second.id, {
        clinicName: "B",
        slug,
        timezone: "UTC",
        doctorName: "Dr B",
        specialty: undefined,
        phone: undefined,
        address: undefined,
      }),
    ).rejects.toBeInstanceOf(SlugTakenError);

    const leftovers = await withSystem((tx) =>
      tx.membership.count({ where: { userId: second.id } }),
    );
    expect(leftovers).toBe(0);
  });
});

describe("clinic settings", () => {
  it("updates profile and merges JSONB details", async () => {
    const slug = unique("renamed");
    await updateClinicSettings(owner, {
      name: "Smile Dental",
      slug,
      timezone: "Europe/Paris",
      phone: "+961 1 234 567",
      address: undefined,
      description: "Family dentistry",
      website: "https://smile.example",
      languages: ["ar", "en"],
    });
    const clinic = await withTenant({ clinicId: owner.clinicId }, (tx) =>
      tx.clinic.findUniqueOrThrow({ where: { id: owner.clinicId } }),
    );
    expect(clinic).toMatchObject({
      name: "Smile Dental",
      slug,
      timezone: "Europe/Paris",
    });
    expect(clinic.details).toEqual({
      description: "Family dentistry",
      website: "https://smile.example",
      languages: ["ar", "en"],
    });
  });
});

describe("services", () => {
  it("supports create, update, toggle and soft delete", async () => {
    const input = {
      name: "Consultation",
      description: null,
      durationMinutes: 30,
      price: 2500,
      active: true,
    };
    const service = await createService(owner, input);
    expect(
      await updateService(owner, service.id, { ...input, durationMinutes: 45 }),
    ).toBe(true);
    expect(await setServiceActive(owner, service.id, false)).toBe(true);

    let listed = await listServices(owner.clinicId);
    expect(listed).toHaveLength(1);
    expect(listed[0]).toMatchObject({
      durationMinutes: 45,
      active: false,
      priceCents: 2500,
    });

    expect(await deleteService(owner, service.id)).toBe(true);
    listed = await listServices(owner.clinicId);
    expect(listed).toEqual([]);
    expect(await updateService(owner, service.id, input)).toBe(false);
  });

  it("cannot touch another clinic's service", async () => {
    const other = await onboard();
    const service = await createService(other, {
      name: "Theirs",
      description: null,
      durationMinutes: 20,
      price: 0,
      active: true,
    });
    expect(await deleteService(owner, service.id)).toBe(false);
    expect(await listServices(other.clinicId)).toHaveLength(1);
  });
});

describe("availability", () => {
  it("replaces the weekly schedule atomically", async () => {
    const doctor = await getManagedDoctor(owner);
    const schedule = emptySchedule();
    schedule[6] = [
      { startMinute: 600, endMinute: 780 },
      { startMinute: 840, endMinute: 1080 },
    ];
    await replaceWeeklySchedule(owner, doctor!.id, schedule);
    expect(await getWeeklySchedule(owner.clinicId, doctor!.id)).toEqual(
      schedule,
    );
  });

  it("adds, lists and removes upcoming time off", async () => {
    const doctor = await getManagedDoctor(owner);
    const entry = await addTimeOff(owner, doctor!.id, {
      startsAt: new Date("2031-08-01T06:00:00Z"),
      endsAt: new Date("2031-08-10T18:00:00Z"),
      reason: "Vacation",
    });
    const upcoming = await listUpcomingTimeOff(owner.clinicId, doctor!.id);
    expect(upcoming.map((timeOff) => timeOff.id)).toContain(entry.id);

    const other = await onboard();
    expect(await removeTimeOff(other, entry.id)).toBe(false);
    expect(await removeTimeOff(owner, entry.id)).toBe(true);
  });
});
