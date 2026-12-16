import type { Locale } from "@/lib/i18n/config";
import type { Messages } from "@/lib/i18n/messages/en";
import { messagesFor } from "@/lib/i18n/translate";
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

const Changes = ({
  entry,
  t,
}: {
  entry: AuditEntry;
  t: Messages["dash"]["audit"];
}) => {
  const changes = changedFields(entry.oldData, entry.newData);
  if (changes.length === 0)
    return <span className="text-muted-foreground">—</span>;
  return (
    <details>
      <summary className="cursor-pointer text-sm">
        {t.fields(changes.length)}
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

type AuditTableProps = {
  items: AuditEntry[];
  timezone: string;
  locale?: Locale;
};

/** Read-only list of audit entries, times shown in `timezone`. */
export const AuditTable = ({
  items,
  timezone,
  locale = "en",
}: AuditTableProps) => {
  const t = messagesFor(locale).dash.audit;
  if (items.length === 0) {
    return (
      <p className="text-muted-foreground rounded-lg border border-dashed p-10 text-center text-sm">
        {t.empty}
      </p>
    );
  }
  return (
    <div className="rounded-lg border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t.when}</TableHead>
            <TableHead>{t.who}</TableHead>
            <TableHead>{t.what}</TableHead>
            <TableHead>{t.changes}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((entry) => {
            const label = recordLabel(entry.oldData, entry.newData);
            return (
              <TableRow key={entry.id} className="align-top">
                <TableCell className="whitespace-nowrap tabular-nums">
                  {formatInTimeZone(entry.createdAt, timezone, locale)}
                </TableCell>
                <TableCell>
                  {entry.actor ? (
                    <span title={entry.actor.email}>
                      {entry.actor.name ?? entry.actor.email}
                    </span>
                  ) : (
                    <span className="text-muted-foreground">{t.system}</span>
                  )}
                </TableCell>
                <TableCell>
                  <div className="flex flex-col gap-1">
                    <span className="flex items-center gap-2">
                      <Badge variant="outline">
                        {t.actions[entry.action] ??
                          AUDIT_ACTION_LABELS[entry.action]}
                      </Badge>
                      {t.tables[entry.tableName] ??
                        AUDIT_TABLE_LABELS[entry.tableName] ??
                        entry.tableName}
                    </span>
                    {label && (
                      <span className="text-muted-foreground text-sm">
                        {label}
                      </span>
                    )}
                  </div>
                </TableCell>
                <TableCell>
                  <Changes entry={entry} t={t} />
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
};
