import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { setAppointmentStatus } from "@/features/appointments/service";
import {
  bookAppointment,
  getPublicClinic,
  type PublicClinic,
} from "@/features/booking/service";
import { createDoctor, removeDoctor } from "@/features/doctors/service";
import {
  acceptInvitation,
  changeMemberRole,
  createInvitation,
  getInvitationPreview,
  listOpenInvitations,
  listTeam,
  removeMember,
  revokeInvitation,
} from "@/features/team/service";
import { db } from "@/lib/db/client";
import {
  toClinicId,
  withSystem,
  withTenant,
  type ClinicId,
} from "@/lib/db/tenant";
import { addLocalDays, localToday } from "@/lib/scheduling/slots";
import { PLANS } from "@/lib/billing/plans";
import { unique } from "./helpers";

const PRO = PLANS.pro;

type Setup = {
  clinicId: ClinicId;
  slug: string;
  ownerId: string;
  ownerMembershipId: string;
  doctorIds: [string, string];
  serviceId: string;
};

/** UTC clinic, one owner, two doctors open 09:00-17:00 every day. */
const setupClinic = async (): Promise<Setup> => {
  const slug = unique("team");
  const owner = await db.user.create({
    data: { email: `${unique("owner")}@x.io`, name: "Owner" },
  });
  return withSystem(async (tx) => {
    const clinic = await tx.clinic.create({
      data: { name: "Team clinic", slug, timezone: "UTC" },
    });
    const membership = await tx.membership.create({
      data: { clinicId: clinic.id, userId: owner.id, role: "OWNER" },
    });
    const first = await tx.doctor.create({
      data: { clinicId: clinic.id, name: "Dr A" },
    });
    const second = await tx.doctor.create({
      data: { clinicId: clinic.id, name: "Dr B" },
    });
    for (const doctor of [first, second]) {
      await tx.availabilityRule.createMany({
        data: [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({
          clinicId: clinic.id,
          doctorId: doctor.id,
          weekday,
          startMinute: 9 * 60,
          endMinute: 17 * 60,
        })),
      });
    }
    const service = await tx.service.create({
      data: { clinicId: clinic.id, name: "Checkup", durationMinutes: 30 },
    });
    return {
      clinicId: toClinicId(clinic.id),
      slug,
      ownerId: owner.id,
      ownerMembershipId: membership.id,
      doctorIds: [first.id, second.id],
      serviceId: service.id,
    };
  });
};

const slotAt = (time: string, offset = 2) =>
  new Date(
    `${addLocalDays(localToday(new Date(), "UTC"), offset)}T${time}:00Z`,
  );

const book = (clinic: PublicClinic, serviceId: string, doctorId: string) =>
  bookAppointment(clinic, {
    serviceId,
    doctorId,
    startsAt: slotAt("10:00"),
    name: "Pat",
    email: `${unique("pat")}@x.io`,
    phone: null,
    notes: null,
    idempotencyKey: randomUUID(),
  });

const newUser = (email: string) =>
  db.user.create({ data: { email, name: "New person" } });

let setup: Setup;
let owner: { clinicId: ClinicId; userId: string };

beforeEach(async () => {
  setup = await setupClinic();
  owner = { clinicId: setup.clinicId, userId: setup.ownerId };
});

describe("invitations", () => {
  it("creates one open invite per email; re-inviting replaces the link", async () => {
    const email = `${unique("inv")}@x.io`;
    const first = await createInvitation(owner, { email, role: "STAFF" }, PRO);
    const second = await createInvitation(
      owner,
      { email, role: "DOCTOR" },
      PRO,
    );
    if (!first.ok || !second.ok) throw new Error("invite failed");
    expect(second.invitationId).toBe(first.invitationId);

    const open = await listOpenInvitations(setup.clinicId);
    expect(open).toHaveLength(1);
    expect(open[0]?.role).toBe("DOCTOR");
    expect((await getInvitationPreview(first.token)).status).toBe("not_found");
    expect((await getInvitationPreview(second.token)).status).toBe("valid");
  });

  it("refuses to invite someone already on the team", async () => {
    const ownerEmail = (
      await db.user.findUniqueOrThrow({ where: { id: setup.ownerId } })
    ).email;
    if (!ownerEmail) throw new Error("owner has no email");
    const result = await createInvitation(
      owner,
      {
        email: ownerEmail,
        role: "STAFF",
      },
      PRO,
    );
    expect(result).toEqual({ ok: false, reason: "already_member" });
  });

  it("the DB rejects a second open invite and owner invites", async () => {
    const email = `${unique("dup")}@x.io`;
    const row = (role: "STAFF" | "OWNER") => ({
      clinicId: setup.clinicId,
      email,
      role,
      tokenHash: randomUUID(),
      expiresAt: new Date(Date.now() + 60_000),
    });
    await withTenant(owner, (tx) =>
      tx.invitation.create({ data: row("STAFF") }),
    );
    await expect(
      withTenant(owner, (tx) => tx.invitation.create({ data: row("STAFF") })),
    ).rejects.toThrow();
    await expect(
      withTenant(owner, (tx) =>
        tx.invitation.create({
          data: { ...row("OWNER"), email: `${unique("o")}@x.io` },
        }),
      ),
    ).rejects.toThrow();
  });

  it("other clinics can't see invitations (RLS)", async () => {
    await createInvitation(
      owner,
      {
        email: `${unique("rls")}@x.io`,
        role: "STAFF",
      },
      PRO,
    );
    const other = await setupClinic();
    const seen = await withTenant({ clinicId: other.clinicId }, (tx) =>
      tx.invitation.findMany({ where: { clinicId: setup.clinicId } }),
    );
    expect(seen).toEqual([]);
  });

  it("revoked and expired invites can't be accepted", async () => {
    const email = `${unique("dead")}@x.io`;
    const user = await newUser(email);
    const invite = await createInvitation(owner, { email, role: "STAFF" }, PRO);
    if (!invite.ok) throw new Error("invite failed");

    const later = new Date(Date.now() + 8 * 24 * 60 * 60_000);
    expect(
      await acceptInvitation(
        { id: user.id, email, name: null },
        invite.token,
        later,
      ),
    ).toEqual({ ok: false, reason: "expired" });

    expect(await revokeInvitation(owner, invite.invitationId)).toBe(true);
    expect(
      await acceptInvitation({ id: user.id, email, name: null }, invite.token),
    ).toEqual({ ok: false, reason: "revoked" });
  });

  it("only the invited email can accept", async () => {
    const invite = await createInvitation(
      owner,
      {
        email: `${unique("right")}@x.io`,
        role: "STAFF",
      },
      PRO,
    );
    if (!invite.ok) throw new Error("invite failed");
    const wrongEmail = `${unique("wrong")}@x.io`;
    const wrong = await newUser(wrongEmail);
    expect(
      await acceptInvitation(
        { id: wrong.id, email: wrongEmail, name: null },
        invite.token,
      ),
    ).toEqual({ ok: false, reason: "wrong_account" });
  });

  it("accepting as a doctor joins the clinic once and creates a profile", async () => {
    const email = `${unique("doc")}@x.io`;
    const user = await newUser(email);
    const invite = await createInvitation(
      owner,
      { email, role: "DOCTOR" },
      PRO,
    );
    if (!invite.ok) throw new Error("invite failed");
    const me = { id: user.id, email: email.toUpperCase(), name: "Dr New" };

    const results = await Promise.all(
      [1, 2, 3].map(() => acceptInvitation(me, invite.token)),
    );
    for (const result of results) expect(result.ok).toBe(true);

    const team = await listTeam(setup.clinicId);
    const joined = team.filter((member) => member.userId === user.id);
    expect(joined).toHaveLength(1);
    expect(joined[0]?.role).toBe("DOCTOR");
    expect(joined[0]?.doctorId).not.toBeNull();
    expect(
      (await db.user.findUniqueOrThrow({ where: { id: user.id } })).role,
    ).toBe("DOCTOR");
    expect((await getInvitationPreview(invite.token)).status).toBe("accepted");
  });
});

describe("members", () => {
  const addMember = async (role: "OWNER" | "STAFF") => {
    const user = await newUser(`${unique("m")}@x.io`);
    const membership = await withSystem((tx) =>
      tx.membership.create({
        data: { clinicId: setup.clinicId, userId: user.id, role },
      }),
    );
    return { user, membershipId: membership.id };
  };

  it("keeps at least one owner", async () => {
    expect(
      await changeMemberRole(owner, setup.ownerMembershipId, "STAFF", PRO),
    ).toEqual({ ok: false, reason: "last_owner" });
    expect(await removeMember(owner, setup.ownerMembershipId)).toEqual({
      ok: false,
      reason: "last_owner",
    });
  });

  it("two owners demoting each other at once leaves one owner", async () => {
    const second = await addMember("OWNER");
    const results = await Promise.allSettled([
      changeMemberRole(owner, setup.ownerMembershipId, "STAFF", PRO),
      changeMemberRole(owner, second.membershipId, "STAFF", PRO),
    ]);
    const succeeded = results.filter(
      (result) => result.status === "fulfilled" && result.value.ok,
    );
    expect(succeeded).toHaveLength(1);
    const owners = (await listTeam(setup.clinicId)).filter(
      (member) => member.role === "OWNER",
    );
    expect(owners).toHaveLength(1);
  });

  it("making someone a doctor creates their profile", async () => {
    const staff = await addMember("STAFF");
    expect(
      await changeMemberRole(owner, staff.membershipId, "DOCTOR", PRO),
    ).toEqual({ ok: true });
    const member = (await listTeam(setup.clinicId)).find(
      (item) => item.userId === staff.user.id,
    );
    expect(member?.doctorId).not.toBeNull();
  });

  it("removing a member keeps their doctor profile but unlinks it", async () => {
    const staff = await addMember("STAFF");
    await changeMemberRole(owner, staff.membershipId, "DOCTOR", PRO);
    expect(await removeMember(owner, staff.membershipId)).toEqual({ ok: true });

    const team = await listTeam(setup.clinicId);
    expect(team.some((item) => item.userId === staff.user.id)).toBe(false);
    const profiles = await withTenant(owner, (tx) =>
      tx.doctor.findMany({
        where: { clinicId: setup.clinicId, name: "New person" },
      }),
    );
    expect(profiles).toHaveLength(1);
    expect(profiles[0]?.userId).toBeNull();
  });
});

describe("doctors", () => {
  it("two doctors can be booked at the same time", async () => {
    const clinic = await getPublicClinic(setup.slug);
    if (!clinic) throw new Error("clinic not found");
    expect(clinic.doctors).toHaveLength(2);
    const [a, b] = await Promise.all(
      setup.doctorIds.map((doctorId) =>
        book(clinic, setup.serviceId, doctorId),
      ),
    );
    expect(a?.created).toBe(true);
    expect(b?.created).toBe(true);
  });

  it("rejects a doctor from another clinic", async () => {
    const other = await setupClinic();
    const clinic = await getPublicClinic(setup.slug);
    if (!clinic) throw new Error("clinic not found");
    await expect(
      book(clinic, setup.serviceId, other.doctorIds[0]),
    ).rejects.toThrow(/no longer taking bookings/);
  });

  it("won't remove a doctor with upcoming appointments or the last one", async () => {
    const clinic = await getPublicClinic(setup.slug);
    if (!clinic) throw new Error("clinic not found");
    await book(clinic, setup.serviceId, setup.doctorIds[0]);

    const busy = await removeDoctor(owner, setup.doctorIds[0]);
    expect(busy).toEqual({ ok: false, reason: "has_upcoming", count: 1 });
    expect(await removeDoctor(owner, setup.doctorIds[1])).toEqual({ ok: true });

    const extra = await createDoctor(
      owner,
      { name: "Dr C", specialty: null, bio: null },
      PRO,
    );
    if (!extra.ok) throw new Error("doctor limit hit");
    expect(await removeDoctor(owner, extra.id)).toEqual({ ok: true });
    const refreshed = await getPublicClinic(setup.slug);
    expect(refreshed?.doctors.map((doctor) => doctor.id)).toEqual([
      setup.doctorIds[0],
    ]);
  });

  it("a doctor can only change their own appointments", async () => {
    const clinic = await getPublicClinic(setup.slug);
    if (!clinic) throw new Error("clinic not found");
    const theirs = await book(clinic, setup.serviceId, setup.doctorIds[1]);
    const mine = await book(clinic, setup.serviceId, setup.doctorIds[0]);
    const doctor = {
      clinicId: setup.clinicId,
      userId: setup.ownerId,
      role: "DOCTOR" as const,
      doctorId: setup.doctorIds[0],
    };
    const change = { from: "CONFIRMED" as const, to: "CANCELLED" as const };

    const denied = await setAppointmentStatus(
      doctor,
      theirs.appointmentId,
      change,
    );
    expect(denied.ok).toBe(false);
    if (!denied.ok) expect(denied.reason).toBe("forbidden");
    expect(
      await setAppointmentStatus(doctor, mine.appointmentId, change),
    ).toEqual({ ok: true });
  });
});
