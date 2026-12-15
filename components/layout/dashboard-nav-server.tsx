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
    href: "/dashboard/settings",
    label: "Settings",
    permission: "clinic.manage",
  },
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
