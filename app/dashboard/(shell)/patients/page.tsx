import { getMessages } from "@/lib/i18n/server";
import { SearchIcon } from "lucide-react";
import Link from "next/link";
import { PageHeader } from "@/components/layout/page-header";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { listPatients } from "@/features/patients/service";
import { requirePermission } from "@/lib/auth/guards";
import { formatInTimeZone } from "@/lib/scheduling/timezone";

const single = (value: string | string[] | undefined) =>
  typeof value === "string" ? value : undefined;

const pageHref = (query: string, page: number) => {
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  if (page > 1) params.set("page", String(page));
  const search = params.toString();
  return search ? `/dashboard/patients?${search}` : "/dashboard/patients";
};

export default async function PatientsPage({
  searchParams,
}: PageProps<"/dashboard/patients">) {
  const member = await requirePermission("patients.view");
  const params = await searchParams;
  const query = (single(params.q) ?? "").slice(0, 100);
  const requestedPage = Number.parseInt(single(params.page) ?? "1", 10);
  const page =
    Number.isInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
  const { items, total, pageCount } = await listPatients(member.clinicId, {
    query,
    page,
  });
  const { locale, t } = await getMessages();
  const pt = t.dash.patients;

  return (
    <>
      <PageHeader title={pt.title} description={pt.description} />
      <form role="search" className="flex max-w-md gap-2">
        <Input
          name="q"
          type="search"
          defaultValue={query}
          placeholder={pt.searchPlaceholder}
          aria-label={pt.searchLabel}
        />
        <Button type="submit" variant="outline">
          <SearchIcon /> {pt.search}
        </Button>
      </form>
      {items.length === 0 ? (
        <p className="text-muted-foreground rounded-lg border border-dashed p-10 text-center text-sm">
          {query ? pt.noMatch(query) : pt.empty}
        </p>
      ) : (
        <div className="rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t.dash.common.name}</TableHead>
                <TableHead>{pt.contact}</TableHead>
                <TableHead className="text-end">{pt.appointments}</TableHead>
                <TableHead>{pt.latest}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((patient) => (
                <TableRow key={patient.id}>
                  <TableCell>
                    <Link
                      href={`/dashboard/patients/${patient.id}`}
                      className="font-medium hover:underline"
                    >
                      {patient.name}
                    </Link>
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    <div className="flex flex-col">
                      <span>{patient.email}</span>
                      {patient.phone && <span>{patient.phone}</span>}
                    </div>
                  </TableCell>
                  <TableCell className="text-end tabular-nums">
                    {patient.appointmentCount}
                  </TableCell>
                  <TableCell className="tabular-nums">
                    {patient.latestAppointmentAt
                      ? formatInTimeZone(
                          patient.latestAppointmentAt,
                          member.clinic.timezone,
                          locale,
                        )
                      : "—"}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      {pageCount > 1 && (
        <nav
          aria-label={t.dash.common.pages}
          className="flex items-center justify-between gap-2 text-sm"
        >
          <span className="text-muted-foreground tabular-nums">
            {t.dash.common.pageOf(page, pageCount)} · {pt.total(total)}
          </span>
          <div className="flex gap-2">
            {page > 1 && (
              <Link
                href={pageHref(query, page - 1)}
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                {t.dash.common.previous}
              </Link>
            )}
            {page < pageCount && (
              <Link
                href={pageHref(query, page + 1)}
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                {t.dash.common.next}
              </Link>
            )}
          </div>
        </nav>
      )}
    </>
  );
}
