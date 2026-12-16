import { getMessages } from "@/lib/i18n/server";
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
  const { locale, t } = await getMessages();

  return (
    <>
      <PageHeader
        title={t.dash.audit.title}
        description={t.dash.audit.description}
      />
      <AuditTable
        items={items}
        timezone={member.clinic.timezone}
        locale={locale}
      />
      <Pager
        page={page}
        pageCount={pageCount}
        summary={t.dash.audit.entries(total)}
        hrefFor={(next) => `/dashboard/audit?page=${next}`}
      />
    </>
  );
}
