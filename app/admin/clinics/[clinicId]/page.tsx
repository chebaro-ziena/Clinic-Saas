import Link from "next/link";
import { notFound } from "next/navigation";
import { Pager, pageParam } from "@/components/layout/pager";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { accessBadge } from "@/features/admin/format";
import { EndGrantButton } from "@/features/admin/components/end-grant-button";
import { GrantRequestForm } from "@/features/admin/components/grant-request-form";
import {
  getClinicForAdmin,
  getClinicTeamForAdmin,
  getLiveGrant,
} from "@/features/admin/service";
import { AuditTable } from "@/features/audit/components/audit-table";
import { listAuditLogAsAdmin } from "@/features/audit/service";
import { requireAdmin } from "@/lib/auth/guards";
import { ROLE_LABELS } from "@/lib/auth/permissions";
import {
  AccessGrantRequiredError,
  toClinicId,
  type ClinicId,
} from "@/lib/db/tenant";
import { z } from "zod";

const utcTime = (date: Date) => `${date.toISOString().slice(11, 16)} UTC`;

/** Team and audit log under the grant, or null if it ran out meanwhile. */
const loadGrantedData = async (
  adminId: string,
  clinicId: ClinicId,
  page: number,
) => {
  try {
    const team = await getClinicTeamForAdmin(adminId, clinicId);
    const audit = await listAuditLogAsAdmin(adminId, clinicId, page);
    return { team, audit };
  } catch (error) {
    if (error instanceof AccessGrantRequiredError) return null;
    throw error;
  }
};

export default async function AdminClinicPage({
  params,
  searchParams,
}: PageProps<"/admin/clinics/[clinicId]">) {
  const admin = await requireAdmin();
  const parsed = z.cuid().safeParse((await params).clinicId);
  if (!parsed.success) notFound();
  const clinic = await getClinicForAdmin(admin.id, parsed.data);
  if (!clinic) notFound();
  const clinicId = toClinicId(clinic.id);
  const page = pageParam((await searchParams).page);
  const grant = await getLiveGrant(admin.id, clinicId);
  const granted = grant && (await loadGrantedData(admin.id, clinicId, page));
  const badge = accessBadge(clinic.access);

  return (
    <>
      <PageHeader
        title={clinic.name}
        description={`/c/${clinic.slug} · ${clinic.timezone}${clinic.deletedAt ? " · deleted" : ""}`}
        actions={
          <Link
            href="/admin"
            className={buttonVariants({ variant: "outline" })}
          >
            All clinics
          </Link>
        }
      />
      <Card>
        <CardHeader>
          <CardTitle>Billing and usage</CardTitle>
          <CardDescription>
            <Badge variant={badge.variant}>{badge.label}</Badge>
          </CardDescription>
        </CardHeader>
        <CardContent>
          <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
            <dt className="text-muted-foreground">Doctors</dt>
            <dd className="tabular-nums">{clinic.usage.doctors}</dd>
            <dt className="text-muted-foreground">Team members</dt>
            <dd className="tabular-nums">{clinic.usage.members}</dd>
            <dt className="text-muted-foreground">Patients</dt>
            <dd className="tabular-nums">{clinic.usage.patients}</dd>
            <dt className="text-muted-foreground">
              Appointments, last 30 days
            </dt>
            <dd className="tabular-nums">{clinic.usage.recentAppointments}</dd>
          </dl>
        </CardContent>
      </Card>
      {grant && granted ? (
        <>
          <Card>
            <CardHeader>
              <CardTitle>Break-glass access open</CardTitle>
              <CardDescription>
                Until {utcTime(grant.expiresAt)}. Reason: {grant.reason}. Every
                page view is logged, and the clinic sees this grant in its audit
                log.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <EndGrantButton clinicId={clinic.id} grantId={grant.id} />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Team</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="flex flex-col gap-1 text-sm">
                {granted.team.map((member) => (
                  <li key={member.email} className="flex justify-between gap-2">
                    <span className="truncate">
                      {member.name ?? member.email}
                    </span>
                    <span className="text-muted-foreground">
                      {ROLE_LABELS[member.role]}
                    </span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
          <h2 className="text-lg font-semibold">Audit log</h2>
          <AuditTable items={granted.audit.items} timezone={clinic.timezone} />
          <Pager
            page={page}
            pageCount={granted.audit.pageCount}
            summary={`${granted.audit.total} entries`}
            hrefFor={(next) => `/admin/clinics/${clinic.id}?page=${next}`}
          />
        </>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Clinic data is locked</CardTitle>
            <CardDescription>
              The team and the audit log contain personal data. Open
              time-limited access with a reason to view them.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <GrantRequestForm clinicId={clinic.id} />
          </CardContent>
        </Card>
      )}
    </>
  );
}
