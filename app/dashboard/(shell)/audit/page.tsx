import { Pager, pageParam } from "@/components/layout/pager";
import { PageHeader } from "@/components/layout/page-header";
import { AuditTable } from "@/features/audit/components/audit-table";
import { listClinicAuditLog } from "@/features/audit/service";
import { requirePermission } from "@/lib/auth/guards";

export default async function AuditLogPage({
  searchParams,
}: PageProps<"/dashboard/audit">) {
  const member = await requirePermission("audit.view");
  const page = pageParam((await searchParams).page);
  const { items, total, pageCount } = await listClinicAuditLog(
    member.clinicId,
    page,
  );

  return (
    <>
      <PageHeader
        title="Audit log"
        description="Every change to your clinic's data, who made it and when. Entries can't be edited or removed."
      />
      <AuditTable items={items} timezone={member.clinic.timezone} />
      <Pager
        page={page}
        pageCount={pageCount}
        summary={`${total} entries`}
        hrefFor={(next) => `/dashboard/audit?page=${next}`}
      />
    </>
  );
}
