import type { Messages } from "@/lib/i18n/messages/en";
import { getMessages } from "@/lib/i18n/server";
import Link from "next/link";
import { getBillingAccess } from "@/lib/billing/service";
import { DashboardNav, type NavLink } from "@/components/layout/dashboard-nav";
import { ClinicSwitcher } from "@/components/layout/clinic-switcher";
import {
  getActiveMembership,
  listMemberships,
  requireUser,
} from "@/lib/auth/guards";
import { can, type Permission } from "@/lib/auth/permissions";

const LINKS: {
  href: NavLink["href"];
  label: Exclude<keyof Messages["nav"], "label">;
  permission?: Permission;
}[] = [
  { href: "/dashboard", label: "overview" },
  {
    href: "/dashboard/appointments",
    label: "appointments",
    permission: "appointments.view",
  },
  {
    href: "/dashboard/analytics",
    label: "analytics",
    permission: "analytics.view",
  },
  {
    href: "/dashboard/patients",
    label: "patients",
    permission: "patients.view",
  },
  {
    href: "/dashboard/doctors",
    label: "doctors",
    permission: "doctors.manage",
  },
  {
    href: "/dashboard/services",
    label: "services",
    permission: "services.manage",
  },
  { href: "/dashboard/availability", label: "availability" },
  { href: "/dashboard/team", label: "team", permission: "team.manage" },
  {
    href: "/dashboard/billing",
    label: "billing",
    permission: "billing.manage",
  },
  {
    href: "/dashboard/settings",
    label: "settings",
    permission: "clinic.manage",
  },
  { href: "/dashboard/audit", label: "audit", permission: "audit.view" },
];

/** Server side of the nav: only shows links the member's role can open. */
export const DashboardNavServer = async () => {
  const user = await requireUser();
  const member = await getActiveMembership(user.id);
  if (!member) return null;
  const { t } = await getMessages();
  const links = LINKS.filter(
    ({ permission }) => !permission || can(member.role, permission),
  ).map(({ href, label }) => ({ href, label: t.nav[label] }));
  return <DashboardNav links={links} label={t.nav.label} />;
};

export const ClinicSwitcherServer = async () => {
  const user = await requireUser();
  const [memberships, member] = [
    await listMemberships(user.id),
    await getActiveMembership(user.id),
  ];
  if (!member || memberships.length < 2) return null;
  return (
    <ClinicSwitcher
      activeClinicId={member.clinicId}
      clinics={memberships.map((item) => ({
        id: item.clinic.id,
        name: item.clinic.name,
      }))}
    />
  );
};

const TRIAL_WARNING_DAYS = 3;

/** Thin bar when the trial ends soon or a payment failed. */
export const BillingBanner = async () => {
  const user = await requireUser();
  const member = await getActiveMembership(user.id);
  if (!member) return null;
  const access = await getBillingAccess(member.clinicId);
  const { t } = await getMessages();
  const message =
    access.state === "past_due"
      ? t.dash.banner.pastDue
      : access.state === "trial" && access.daysLeft <= TRIAL_WARNING_DAYS
        ? t.dash.banner.trialEnds(access.daysLeft)
        : null;
  if (!message) return null;
  return (
    <div role="status" className="bg-muted border-b text-sm">
      <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4 px-6 py-2">
        <span>{message}</span>
        {can(member.role, "billing.manage") ? (
          <Link href="/dashboard/billing" className="font-medium underline">
            {t.dash.banner.goToBilling}
          </Link>
        ) : (
          <span className="text-muted-foreground">
            {t.dash.banner.askOwner}
          </span>
        )}
      </div>
    </div>
  );
};
