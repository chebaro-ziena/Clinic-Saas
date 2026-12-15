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

  return (
    <>
      <PageHeader
        title="Patients"
        description="Everyone who booked with your clinic."
      />
      <form role="search" className="flex max-w-md gap-2">
        <Input
          name="q"
          type="search"
          defaultValue={query}
          placeholder="Name, email or phone"
          aria-label="Search patients"
        />
        <Button type="submit" variant="outline">
          <SearchIcon /> Search
        </Button>
      </form>
      {items.length === 0 ? (
        <p className="text-muted-foreground rounded-lg border border-dashed p-10 text-center text-sm">
          {query
            ? `No patients match "${query}".`
            : "No patients yet. They appear here after their first booking."}
        </p>
      ) : (
        <div className="rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Contact</TableHead>
                <TableHead className="text-right">Appointments</TableHead>
                <TableHead>Latest appointment</TableHead>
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
                  <TableCell className="text-right tabular-nums">
                    {patient.appointmentCount}
                  </TableCell>
                  <TableCell className="tabular-nums">
                    {patient.latestAppointmentAt
                      ? formatInTimeZone(
                          patient.latestAppointmentAt,
                          member.clinic.timezone,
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
          aria-label="Pages"
          className="flex items-center justify-between gap-2 text-sm"
        >
          <span className="text-muted-foreground tabular-nums">
            Page {page} of {pageCount} · {total} patients
          </span>
          <div className="flex gap-2">
            {page > 1 && (
              <Link
                href={pageHref(query, page - 1)}
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                Previous
              </Link>
            )}
            {page < pageCount && (
              <Link
                href={pageHref(query, page + 1)}
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                Next
              </Link>
            )}
          </div>
        </nav>
      )}
    </>
  );
}
