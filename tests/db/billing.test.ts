import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import {
  bookAppointment,
  getPublicClinic,
  NOT_ACCEPTING_BOOKINGS,
} from "@/features/booking/service";
import { createDoctor } from "@/features/doctors/service";
import { changeMemberRole, createInvitation } from "@/features/team/service";
import type { SubscriptionChange } from "@/lib/billing/events";
import { PLANS } from "@/lib/billing/plans";
import {
  accessFromBilling,
  applySubscriptionChange,
  claimCustomerEvent,
  getClinicBilling,
  linkStripeCustomer,
} from "@/lib/billing/service";
import { db } from "@/lib/db/client";
import {
  toClinicId,
  withSystem,
  withTenant,
  type ClinicId,
} from "@/lib/db/tenant";
import { addLocalDays, localToday } from "@/lib/scheduling/slots";
import { unique } from "./helpers";

type Setup = {
  clinicId: ClinicId;
  slug: string;
  ownerId: string;
  serviceId: string;
  doctorId: string;
};

/** UTC clinic with one owner, one doctor open 09:00-17:00 and one service. */
const setupClinic = async (): Promise<Setup> => {
  const slug = unique("bill");
  const owner = await db.user.create({
    data: { email: `${unique("owner")}@x.io`, name: "Owner" },
  });
  return withSystem(async (tx) => {
    const clinic = await tx.clinic.create({
      data: { name: "Billing clinic", slug, timezone: "UTC" },
    });
    await tx.membership.create({
      data: { clinicId: clinic.id, userId: owner.id, role: "OWNER" },
    });
    const doctor = await tx.doctor.create({
      data: { clinicId: clinic.id, userId: owner.id, name: "Dr Bill" },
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
    return {
      clinicId: toClinicId(clinic.id),
      slug,
      ownerId: owner.id,
      serviceId: service.id,
      doctorId: doctor.id,
    };
  });
};

const endTrial = (clinicId: ClinicId) =>
  withSystem((tx) =>
    tx.clinic.update({
      where: { id: clinicId },
      data: { trialEndsAt: new Date(Date.now() - 60_000) },
    }),
  );

const change = (
  customerId: string,
  overrides: Partial<SubscriptionChange> = {},
): SubscriptionChange => ({
  eventId: `evt_${randomUUID()}`,
  eventType: "customer.subscription.updated",
  createdAt: new Date(),
  customerId,
  subscriptionId: `sub_${customerId}`,
  status: "ACTIVE",
  priceId: "price_unknown",
  currentPeriodEnd: new Date(Date.now() + 30 * 24 * 60 * 60_000),
  cancelAtPeriodEnd: false,
  ...overrides,
});

const accessOf = async (clinicId: ClinicId) =>
  accessFromBilling(await getClinicBilling(clinicId));

let setup: Setup;
let owner: { clinicId: ClinicId; userId: string };
let customerId: string;

beforeEach(async () => {
  setup = await setupClinic();
  owner = { clinicId: setup.clinicId, userId: setup.ownerId };
  customerId = `cus_${randomUUID()}`;
});

describe("trial and gating", () => {
  it("new clinics start a 14-day free trial", async () => {
    const access = await accessOf(setup.clinicId);
    expect(access.state).toBe("trial");
    if (access.state === "trial") expect(access.daysLeft).toBe(14);
  });

  it("stops public booking once the trial ends", async () => {
    await endTrial(setup.clinicId);
    const clinic = await getPublicClinic(setup.slug);
    if (!clinic) throw new Error("clinic not found");
    expect(clinic.acceptingBookings).toBe(false);

    const day = addLocalDays(localToday(new Date(), "UTC"), 2);
    await expect(
      bookAppointment(clinic, {
        serviceId: setup.serviceId,
        doctorId: setup.doctorId,
        startsAt: new Date(`${day}T10:00:00Z`),
        name: "Pat",
        email: `${unique("pat")}@x.io`,
        phone: null,
        notes: null,
        idempotencyKey: randomUUID(),
      }),
    ).rejects.toThrow(NOT_ACCEPTING_BOOKINGS);
  });

  it("other clinics can't read the subscription (RLS)", async () => {
    await linkStripeCustomer(owner, customerId);
    const other = await setupClinic();
    const seen = await withTenant({ clinicId: other.clinicId }, (tx) =>
      tx.subscription.findMany({ where: { clinicId: setup.clinicId } }),
    );
    expect(seen).toEqual([]);
  });
});

describe("Stripe customer link", () => {
  it("stores only the customer; access stays on the trial", async () => {
    expect(await linkStripeCustomer(owner, customerId)).toBe(customerId);
    // A second, racing link keeps the first customer.
    expect(await linkStripeCustomer(owner, "cus_other")).toBe(customerId);
    const { subscription } = await getClinicBilling(setup.clinicId);
    expect(subscription?.status).toBe("INCOMPLETE");
    expect((await accessOf(setup.clinicId)).state).toBe("trial");
  });
});

describe("subscription webhooks", () => {
  beforeEach(async () => {
    await linkStripeCustomer(owner, customerId);
    await endTrial(setup.clinicId);
  });

  it("activates the clinic from the webhook", async () => {
    expect((await accessOf(setup.clinicId)).active).toBe(false);
    expect(await applySubscriptionChange(change(customerId))).toBe("applied");
    const access = await accessOf(setup.clinicId);
    expect(access.state).toBe("subscribed");
    // Unknown price: the most restrictive plan.
    expect(access.active && access.plan.id).toBe("starter");
  });

  it("applies a duplicated event once, even concurrently", async () => {
    const event = change(customerId);
    const results = await Promise.all([
      applySubscriptionChange(event),
      applySubscriptionChange(event),
      applySubscriptionChange(event),
    ]);
    expect(results.filter((result) => result === "applied")).toHaveLength(1);
    expect(results.filter((result) => result === "duplicate")).toHaveLength(2);
  });

  it("ignores events older than the last applied one", async () => {
    const now = Date.now();
    await applySubscriptionChange(
      change(customerId, { createdAt: new Date(now), status: "CANCELED" }),
    );
    expect(
      await applySubscriptionChange(
        change(customerId, { createdAt: new Date(now - 5_000) }),
      ),
    ).toBe("stale");
    expect((await accessOf(setup.clinicId)).active).toBe(false);
  });

  it("a late cancel of a replaced subscription doesn't end the live one", async () => {
    await applySubscriptionChange(
      change(customerId, { subscriptionId: `sub_new_${customerId}` }),
    );
    expect(
      await applySubscriptionChange(
        change(customerId, {
          subscriptionId: `sub_old_${customerId}`,
          status: "CANCELED",
          eventType: "customer.subscription.deleted",
        }),
      ),
    ).toBe("other_subscription");
    expect((await accessOf(setup.clinicId)).state).toBe("subscribed");
  });

  it("cancelling turns access off; past due keeps it on", async () => {
    const now = Date.now();
    await applySubscriptionChange(
      change(customerId, { status: "PAST_DUE", createdAt: new Date(now) }),
    );
    expect((await accessOf(setup.clinicId)).state).toBe("past_due");
    await applySubscriptionChange(
      change(customerId, {
        status: "CANCELED",
        createdAt: new Date(now + 1000),
      }),
    );
    expect(await accessOf(setup.clinicId)).toMatchObject({
      active: false,
      reason: "canceled",
    });
  });

  it("claims events for unknown customers without effects", async () => {
    expect(await applySubscriptionChange(change("cus_nobody"))).toBe(
      "unknown_customer",
    );
  });

  it("claims side-effect events once and resolves the clinic", async () => {
    const event = {
      eventId: `evt_${randomUUID()}`,
      eventType: "invoice.payment_failed",
      customerId,
    };
    expect(await claimCustomerEvent(event)).toEqual({
      clinicId: setup.clinicId,
      clinicName: "Billing clinic",
    });
    expect(await claimCustomerEvent(event)).toBeNull();
  });
});

describe("plan limits", () => {
  const doctorInput = { name: "Dr Extra", specialty: null, bio: null };

  it("blocks doctors beyond the plan", async () => {
    expect(await createDoctor(owner, doctorInput, PLANS.starter)).toEqual({
      ok: false,
      reason: "doctor_limit",
    });
    expect((await createDoctor(owner, doctorInput, PLANS.pro)).ok).toBe(true);
  });

  it("two requests for the last doctor slot: only one wins", async () => {
    const results = await Promise.all([
      createDoctor(owner, doctorInput, { maxDoctors: 2 }),
      createDoctor(owner, doctorInput, { maxDoctors: 2 }),
    ]);
    expect(results.filter((result) => result.ok)).toHaveLength(1);
  });

  it("counts pending invites as seats", async () => {
    const limits = { ...PLANS.pro, maxMembers: 2 };
    const first = await createInvitation(
      owner,
      { email: `${unique("a")}@x.io`, role: "STAFF" },
      limits,
    );
    expect(first.ok).toBe(true);
    expect(
      await createInvitation(
        owner,
        { email: `${unique("b")}@x.io`, role: "STAFF" },
        limits,
      ),
    ).toEqual({ ok: false, reason: "seat_limit" });
  });

  it("counts doctor profiles and doctor invites against the doctor limit", async () => {
    expect(
      await createInvitation(
        owner,
        { email: `${unique("d")}@x.io`, role: "DOCTOR" },
        PLANS.starter,
      ),
    ).toEqual({ ok: false, reason: "doctor_limit" });
    // Staff invites still fit.
    expect(
      (
        await createInvitation(
          owner,
          { email: `${unique("s")}@x.io`, role: "STAFF" },
          PLANS.starter,
        )
      ).ok,
    ).toBe(true);
  });

  it("won't make someone a doctor past the limit", async () => {
    const user = await db.user.create({
      data: { email: `${unique("staff")}@x.io` },
    });
    const membership = await withSystem((tx) =>
      tx.membership.create({
        data: { clinicId: setup.clinicId, userId: user.id, role: "STAFF" },
      }),
    );
    expect(
      await changeMemberRole(owner, membership.id, "DOCTOR", PLANS.starter),
    ).toEqual({ ok: false, reason: "doctor_limit" });
    const unchanged = await withTenant(owner, (tx) =>
      tx.membership.findUniqueOrThrow({ where: { id: membership.id } }),
    );
    expect(unchanged.role).toBe("STAFF");
  });
});
