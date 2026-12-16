import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  AUDIT_ACTION_LABELS,
  AUDIT_TABLE_LABELS,
  changedFields,
  recordLabel,
} from "@/features/audit/format";
import type { AuditEntry } from "@/features/audit/service";
import { formatInTimeZone } from "@/lib/scheduling/timezone";

const MAX_FIELDS = 12;

const Changes = ({ entry }: { entry: AuditEntry }) => {
  const changes = changedFields(entry.oldData, entry.newData);
  if (changes.length === 0)
    return <span className="text-muted-foreground">—</span>;
  return (
    <details>
      <summary className="cursor-pointer text-sm">
        {changes.length} field{changes.length === 1 ? "" : "s"}
      </summary>
      <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
        {changes.slice(0, MAX_FIELDS).map((change) => (
          <div key={change.field} className="contents">
            <dt className="font-medium">{change.field}</dt>
            <dd className="text-muted-foreground break-all">
              {entry.action === "UPDATE"
                ? `${change.before ?? "∅"} → ${change.after ?? "∅"}`
                : (change.after ?? change.before ?? "∅")}
            </dd>
          </div>
        ))}
      </dl>
    </details>
  );
};

type AuditTableProps = { items: AuditEntry[]; timezone: string };

/** Read-only list of audit entries, times shown in `timezone`. */
export const AuditTable = ({ items, timezone }: AuditTableProps) => {
  if (items.length === 0) {
    return (
      <p className="text-muted-foreground rounded-lg border border-dashed p-10 text-center text-sm">
        No changes recorded yet.
      </p>
    );
  }
  return (
    <div className="rounded-lg border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>When</TableHead>
            <TableHead>Who</TableHead>
            <TableHead>What</TableHead>
            <TableHead>Changes</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((entry) => {
            const label = recordLabel(entry.oldData, entry.newData);
            return (
              <TableRow key={entry.id} className="align-top">
                <TableCell className="whitespace-nowrap tabular-nums">
                  {formatInTimeZone(entry.createdAt, timezone)}
                </TableCell>
                <TableCell>
                  {entry.actor ? (
                    <span title={entry.actor.email}>
                      {entry.actor.name ?? entry.actor.email}
                    </span>
                  ) : (
                    <span className="text-muted-foreground">System</span>
                  )}
                </TableCell>
                <TableCell>
                  <div className="flex flex-col gap-1">
                    <span className="flex items-center gap-2">
                      <Badge variant="outline">
                        {AUDIT_ACTION_LABELS[entry.action]}
                      </Badge>
                      {AUDIT_TABLE_LABELS[entry.tableName] ?? entry.tableName}
                    </span>
                    {label && (
                      <span className="text-muted-foreground text-sm">
                        {label}
                      </span>
                    )}
                  </div>
                </TableCell>
                <TableCell>
                  <Changes entry={entry} />
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
};
