import { SearchIcon } from "lucide-react";
import Link from "next/link";
import { Pager, pageParam } from "@/components/layout/pager";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { accessBadge } from "@/features/admin/format";
import {
  getPlatformStats,
  listClinicsForAdmin,
} from "@/features/admin/service";
import { requireAdmin } from "@/lib/auth/guards";
import { formatInTimeZone } from "@/lib/scheduling/timezone";

const pageHref = (query: string, page: number) => {
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  if (page > 1) params.set("page", String(page));
  const search = params.toString();
  return search ? `/admin?${search}` : "/admin";
};

export default async function AdminPage({ searchParams }: PageProps<"/admin">) {
  const admin = await requireAdmin();
  const params = await searchParams;
  const query = (typeof params.q === "string" ? params.q : "").slice(0, 100);
  const page = pageParam(params.page);
  const stats = await getPlatformStats(admin.id);
  const { items, total, pageCount } = await listClinicsForAdmin(admin.id, {
    query,
    page,
  });

  const tiles = [
    { label: "Clinics", value: stats.clinics },
    { label: "Active (trial or paid)", value: stats.activeClinics },
    { label: "Users", value: stats.users },
    { label: "Appointments, last 30 days", value: stats.recentAppointments },
  ];

  return (
    <>
      <PageHeader
        title="Platform"
        description="Every clinic on ClinicSaas. Read-only."
      />
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {tiles.map((tile) => (
          <Card key={tile.label}>
            <CardHeader>
              <CardDescription>{tile.label}</CardDescription>
              <CardTitle className="text-2xl tabular-nums">
                {tile.value}
              </CardTitle>
            </CardHeader>
          </Card>
        ))}
      </div>
      <form role="search" className="flex max-w-md gap-2">
        <Input
          name="q"
          type="search"
          defaultValue={query}
          placeholder="Clinic name or slug"
          aria-label="Search clinics"
        />
        <Button type="submit" variant="outline">
          <SearchIcon /> Search
        </Button>
      </form>
      {items.length === 0 ? (
        <Card>
          <CardContent className="text-muted-foreground text-center text-sm">
            {query ? `No clinics match "${query}".` : "No clinics yet."}
          </CardContent>
        </Card>
      ) : (
        <div className="rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Clinic</TableHead>
                <TableHead>Plan</TableHead>
                <TableHead className="text-end">Doctors</TableHead>
                <TableHead className="text-end">Team</TableHead>
                <TableHead className="text-end">Patients</TableHead>
                <TableHead className="text-end">Appts (30d)</TableHead>
                <TableHead>Created</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((clinic) => {
                const badge = accessBadge(clinic.access);
                return (
                  <TableRow key={clinic.id}>
                    <TableCell>
                      <Link
                        href={`/admin/clinics/${clinic.id}`}
                        className="font-medium hover:underline"
                      >
                        {clinic.name}
                      </Link>
                      <div className="text-muted-foreground text-xs">
                        /c/{clinic.slug}
                        {clinic.deletedAt && " · deleted"}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant={badge.variant}>{badge.label}</Badge>
                    </TableCell>
                    <TableCell className="text-end tabular-nums">
                      {clinic.usage.doctors}
                    </TableCell>
                    <TableCell className="text-end tabular-nums">
                      {clinic.usage.members}
                    </TableCell>
                    <TableCell className="text-end tabular-nums">
                      {clinic.usage.patients}
                    </TableCell>
                    <TableCell className="text-end tabular-nums">
                      {clinic.usage.recentAppointments}
                    </TableCell>
                    <TableCell className="whitespace-nowrap tabular-nums">
                      {formatInTimeZone(clinic.createdAt, "UTC")}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
      <Pager
        page={page}
        pageCount={pageCount}
        summary={`${total} clinics`}
        hrefFor={(next) => pageHref(query, next)}
      />
    </>
  );
}
