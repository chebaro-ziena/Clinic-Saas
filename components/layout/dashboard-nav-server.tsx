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

const LINKS: (NavLink & { permission?: Permission })[] = [
  { href: "/dashboard", label: "Overview" },
  {
    href: "/dashboard/appointments",
    label: "Appointments",
    permission: "appointments.view",
  },
  {
    href: "/dashboard/analytics",
    label: "Analytics",
    permission: "analytics.view",
  },
  {
    href: "/dashboard/patients",
    label: "Patients",
    permission: "patients.view",
  },
  {
    href: "/dashboard/doctors",
    label: "Doctors",
    permission: "doctors.manage",
  },
  {
    href: "/dashboard/services",
    label: "Services",
    permission: "services.manage",
  },
  { href: "/dashboard/availability", label: "Availability" },
  { href: "/dashboard/team", label: "Team", permission: "team.manage" },
  {
    href: "/dashboard/billing",
    label: "Billing",
    permission: "billing.manage",
  },
  {
    href: "/dashboard/settings",
    label: "Settings",
    permission: "clinic.manage",
  },
  { href: "/dashboard/audit", label: "Audit log", permission: "audit.view" },
];

/** Server side of the nav: only shows links the member's role can open. */
export const DashboardNavServer = async () => {
  const user = await requireUser();
  const member = await getActiveMembership(user.id);
  if (!member) return null;
  const links = LINKS.filter(
    ({ permission }) => !permission || can(member.role, permission),
  ).map(({ href, label }) => ({ href, label }));
  return <DashboardNav links={links} />;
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
  const message =
    access.state === "past_due"
      ? "Your last payment failed. Update your card to keep the clinic running."
      : access.state === "trial" && access.daysLeft <= TRIAL_WARNING_DAYS
        ? `Your free trial ends in ${access.daysLeft} day${access.daysLeft === 1 ? "" : "s"}.`
        : null;
  if (!message) return null;
  return (
    <div role="status" className="bg-muted border-b text-sm">
      <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4 px-6 py-2">
        <span>{message}</span>
        {can(member.role, "billing.manage") ? (
          <Link href="/dashboard/billing" className="font-medium underline">
            Go to billing
          </Link>
        ) : (
          <span className="text-muted-foreground">Ask the clinic owner.</span>
        )}
      </div>
    </div>
  );
};
