import "server-only";
import { resolveAccess, type BillingAccess } from "@/lib/billing/access";
import { planForPrice } from "@/lib/billing/plans";
import {
  notDeleted,
  toClinicId,
  withAdminAccess,
  type TxClient,
} from "@/lib/db/tenant";
import type {
  MembershipRole,
  SubscriptionStatus,
} from "@/lib/generated/prisma/enums";

/**
 * Platform super-admin reads. Every function here crosses tenants through
 * `withAdminAccess`, which records the admin and the purpose in `AccessLog`.
 * Callers must pass `requireAdmin` first and hand over its user id. Read-only.
 */

export const ADMIN_PAGE_SIZE = 25;
const USAGE_WINDOW_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

export type ClinicUsage = {
  doctors: number;
  members: number;
  patients: number;
  /** Appointments that start in the last 30 days (any status). */
  recentAppointments: number;
};

export type AdminClinic = {
  id: string;
  name: string;
  slug: string;
  timezone: string;
  createdAt: Date;
  deletedAt: Date | null;
  access: BillingAccess;
  usage: ClinicUsage;
};

export type PlatformStats = {
  clinics: number;
  activeClinics: number;
  users: number;
  recentAppointments: number;
};

const windowStart = (now: Date) =>
  new Date(now.getTime() - USAGE_WINDOW_DAYS * DAY_MS);

type BillingRow = {
  trialEndsAt: Date;
  subscription: {
    status: SubscriptionStatus;
    stripePriceId: string | null;
    currentPeriodEnd: Date | null;
    cancelAtPeriodEnd: boolean;
  } | null;
};

const accessOf = ({ trialEndsAt, subscription }: BillingRow, now: Date) =>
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
  );

const SUBSCRIPTION_SELECT = {
  status: true,
  stripePriceId: true,
  currentPeriodEnd: true,
  cancelAtPeriodEnd: true,
} as const;

const loadUsage = async (tx: TxClient, clinicIds: string[], now: Date) => {
  const rows = await tx.clinic.findMany({
    where: { id: { in: clinicIds } },
    select: {
      id: true,
      _count: {
        select: {
          doctors: { where: notDeleted },
          memberships: { where: notDeleted },
          patients: { where: notDeleted },
          appointments: {
            where: {
              ...notDeleted,
              startsAt: { gte: windowStart(now), lte: now },
            },
          },
        },
      },
    },
  });
  const usageById = new Map(
    rows.map(({ id, _count }): [string, ClinicUsage] => [
      id,
      {
        doctors: _count.doctors,
        members: _count.memberships,
        patients: _count.patients,
        recentAppointments: _count.appointments,
      },
    ]),
  );
  return (clinicId: string): ClinicUsage =>
    usageById.get(clinicId) ?? {
      doctors: 0,
      members: 0,
      patients: 0,
      recentAppointments: 0,
    };
};

const toAdminClinic = (
  clinic: {
    id: string;
    name: string;
    slug: string;
    timezone: string;
    createdAt: Date;
    deletedAt: Date | null;
    trialEndsAt: Date;
    subscription: {
      status: SubscriptionStatus;
      stripePriceId: string | null;
      currentPeriodEnd: Date | null;
      cancelAtPeriodEnd: boolean;
    } | null;
  },
  usage: ClinicUsage,
  now: Date,
): AdminClinic => ({
  id: clinic.id,
  name: clinic.name,
  slug: clinic.slug,
  timezone: clinic.timezone,
  createdAt: clinic.createdAt,
  deletedAt: clinic.deletedAt,
  access: accessOf(clinic, now),
  usage,
});

const CLINIC_SELECT = {
  id: true,
  name: true,
  slug: true,
  timezone: true,
  createdAt: true,
  deletedAt: true,
  trialEndsAt: true,
  subscription: { select: SUBSCRIPTION_SELECT },
} as const;

/** Clinics matching `query` (name or slug), newest first, deleted ones included. */
export const listClinicsForAdmin = (
  adminId: string,
  { query = "", page = 1 }: { query?: string; page?: number } = {},
  now = new Date(),
) =>
  withAdminAccess(
    {
      actorUserId: adminId,
      purpose: "admin.clinic-search",
      detail: { query: query.trim(), page },
    },
    async (tx) => {
      const term = query.trim();
      const where = term
        ? {
            OR: [
              { name: { contains: term, mode: "insensitive" as const } },
              { slug: { contains: term, mode: "insensitive" as const } },
            ],
          }
        : {};
      const total = await tx.clinic.count({ where });
      const clinics = await tx.clinic.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (page - 1) * ADMIN_PAGE_SIZE,
        take: ADMIN_PAGE_SIZE,
        select: CLINIC_SELECT,
      });
      const usageOf = await loadUsage(
        tx,
        clinics.map((clinic) => clinic.id),
        now,
      );
      return {
        total,
        pageCount: Math.max(1, Math.ceil(total / ADMIN_PAGE_SIZE)),
        items: clinics.map((clinic) =>
          toAdminClinic(clinic, usageOf(clinic.id), now),
        ),
      };
    },
  );

/** Totals across the platform for the admin overview. */
export const getPlatformStats = (
  adminId: string,
  now = new Date(),
): Promise<PlatformStats> =>
  withAdminAccess(
    { actorUserId: adminId, purpose: "admin.overview" },
    async (tx) => {
      const clinics = await tx.clinic.findMany({
        where: notDeleted,
        select: {
          trialEndsAt: true,
          subscription: { select: SUBSCRIPTION_SELECT },
        },
      });
      const activeClinics = clinics.filter(
        (clinic) => accessOf(clinic, now).active,
      ).length;
      const users = await tx.user.count();
      const recentAppointments = await tx.appointment.count({
        where: { ...notDeleted, startsAt: { gte: windowStart(now), lte: now } },
      });
      return {
        clinics: clinics.length,
        activeClinics,
        users,
        recentAppointments,
      };
    },
  );

export type AdminClinicDetail = AdminClinic & {
  team: { email: string; name: string | null; role: MembershipRole }[];
};

/** One clinic with its team, or null if the id is unknown. */
export const getClinicForAdmin = (
  adminId: string,
  clinicId: string,
  now = new Date(),
): Promise<AdminClinicDetail | null> =>
  withAdminAccess(
    {
      actorUserId: adminId,
      purpose: "admin.clinic-view",
      clinicId: toClinicId(clinicId),
    },
    async (tx) => {
      const clinic = await tx.clinic.findUnique({
        where: { id: toClinicId(clinicId) },
        select: CLINIC_SELECT,
      });
      if (!clinic) return null;
      const usageOf = await loadUsage(tx, [clinic.id], now);
      const memberships = await tx.membership.findMany({
        where: { clinicId: clinic.id, ...notDeleted },
        orderBy: { createdAt: "asc" },
        select: { role: true, user: { select: { email: true, name: true } } },
      });
      return {
        ...toAdminClinic(clinic, usageOf(clinic.id), now),
        team: memberships.map((membership) => ({
          email: membership.user.email,
          name: membership.user.name,
          role: membership.role,
        })),
      };
    },
  );
