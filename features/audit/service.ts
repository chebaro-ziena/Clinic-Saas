import "server-only";
import {
  withGrantedAccess,
  withTenant,
  type ClinicId,
  type TxClient,
} from "@/lib/db/tenant";
import type { AuditAction } from "@/lib/generated/prisma/enums";

export const AUDIT_PAGE_SIZE = 50;

export type AuditEntry = {
  id: string;
  action: AuditAction;
  tableName: string;
  recordId: string;
  oldData: unknown;
  newData: unknown;
  createdAt: Date;
  actor: { id: string; email: string; name: string | null } | null;
};

export type AuditPage = {
  items: AuditEntry[];
  total: number;
  pageCount: number;
};

/** One page of a clinic's audit log, newest first (index `clinicId, createdAt DESC`). */
const loadAuditPage = async (
  tx: TxClient,
  clinicId: ClinicId,
  page: number,
): Promise<AuditPage> => {
  const where = { clinicId };
  const total = await tx.auditLog.count({ where });
  const rows = await tx.auditLog.findMany({
    where,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip: (page - 1) * AUDIT_PAGE_SIZE,
    take: AUDIT_PAGE_SIZE,
  });
  const actorIds = [
    ...new Set(
      rows.flatMap((row) => (row.actorUserId ? [row.actorUserId] : [])),
    ),
  ];
  const actors = await tx.user.findMany({
    where: { id: { in: actorIds } },
    select: { id: true, email: true, name: true },
  });
  const actorById = new Map(actors.map((actor) => [actor.id, actor]));
  return {
    total,
    pageCount: Math.max(1, Math.ceil(total / AUDIT_PAGE_SIZE)),
    items: rows.map((row) => ({
      id: row.id.toString(),
      action: row.action,
      tableName: row.tableName,
      recordId: row.recordId,
      oldData: row.oldData,
      newData: row.newData,
      createdAt: row.createdAt,
      actor: (row.actorUserId && actorById.get(row.actorUserId)) || null,
    })),
  };
};

/** For clinic owners: RLS limits the read to their own clinic. */
export const listClinicAuditLog = (clinicId: ClinicId, page = 1) =>
  withTenant({ clinicId }, (tx) => loadAuditPage(tx, clinicId, page));

/** For platform admins with a live access grant (callers must pass `requireAdmin`). */
export const listAuditLogAsAdmin = (
  adminId: string,
  clinicId: ClinicId,
  page = 1,
) =>
  withGrantedAccess(
    {
      actorUserId: adminId,
      purpose: "admin.clinic-audit",
      clinicId,
      detail: { page },
    },
    (tx) => loadAuditPage(tx, clinicId, page),
  );
