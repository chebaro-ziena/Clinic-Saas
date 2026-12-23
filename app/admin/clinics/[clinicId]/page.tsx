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
import { getClinicForAdmin } from "@/features/admin/service";
import { AuditTable } from "@/features/audit/components/audit-table";
import { listAuditLogAsAdmin } from "@/features/audit/service";
import { requireAdmin } from "@/lib/auth/guards";
import { ROLE_LABELS } from "@/lib/auth/permissions";
import { toClinicId } from "@/lib/db/tenant";
import { z } from "zod";

export default async function AdminClinicPage({
  params,
  searchParams,
}: PageProps<"/admin/clinics/[clinicId]">) {
  const admin = await requireAdmin();
  const parsed = z.cuid().safeParse((await params).clinicId);
  if (!parsed.success) notFound();
  const clinic = await getClinicForAdmin(admin.id, parsed.data);
  if (!clinic) notFound();
  const page = pageParam((await searchParams).page);
  const audit = await listAuditLogAsAdmin(
    admin.id,
    toClinicId(clinic.id),
    page,
  );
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
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Billing and usage</CardTitle>
            <CardDescription>
              <Badge variant={badge.variant}>{badge.label}</Badge>
            </CardDescription>
          </CardHeader>
          <CardContent>
            <dl className="grid grid-cols-2 gap-2 text-sm">
              <dt className="text-muted-foreground">Doctors</dt>
              <dd className="tabular-nums">{clinic.usage.doctors}</dd>
              <dt className="text-muted-foreground">Team members</dt>
              <dd className="tabular-nums">{clinic.usage.members}</dd>
              <dt className="text-muted-foreground">Patients</dt>
              <dd className="tabular-nums">{clinic.usage.patients}</dd>
              <dt className="text-muted-foreground">
                Appointments, last 30 days
              </dt>
              <dd className="tabular-nums">
                {clinic.usage.recentAppointments}
              </dd>
            </dl>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Team</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="flex flex-col gap-1 text-sm">
              {clinic.team.map((member) => (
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
      </div>
      <h2 className="text-lg font-semibold">Audit log</h2>
      <AuditTable items={audit.items} timezone={clinic.timezone} />
      <Pager
        page={page}
        pageCount={audit.pageCount}
        summary={`${audit.total} entries`}
        hrefFor={(next) => `/admin/clinics/${clinic.id}?page=${next}`}
      />
    </>
  );
}
