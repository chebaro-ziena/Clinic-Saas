import { getMessages } from "@/lib/i18n/server";
import { PlusIcon } from "lucide-react";
import Link from "next/link";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { createDoctorAction } from "@/features/doctors/actions";
import { DoctorDialog } from "@/features/doctors/components/doctor-dialog";
import { DoctorRowActions } from "@/features/doctors/components/doctor-row-actions";
import { listDoctorsWithStats } from "@/features/doctors/service";
import { requirePermission } from "@/lib/auth/guards";

export default async function DoctorsPage() {
  const member = await requirePermission("doctors.manage");
  const doctors = await listDoctorsWithStats(member.clinicId);
  const { t } = await getMessages();
  const d = t.dash.doctors;

  return (
    <>
      <PageHeader
        title={d.title}
        description={d.description}
        actions={
          <DoctorDialog
            title={d.newTitle}
            description={d.newDescription}
            trigger={
              <Button>
                <PlusIcon /> {d.add}
              </Button>
            }
            action={createDoctorAction}
            submitLabel={d.add}
          />
        }
      />
      <div className="rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{d.doctor}</TableHead>
              <TableHead>{d.login}</TableHead>
              <TableHead className="text-end">{d.upcoming}</TableHead>
              <TableHead className="sr-only">{t.dash.common.actions}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {doctors.map((doctor) => (
              <TableRow key={doctor.id}>
                <TableCell>
                  <div className="flex flex-col">
                    <span className="font-medium">{doctor.name}</span>
                    {doctor.specialty && (
                      <span className="text-muted-foreground text-sm">
                        {doctor.specialty}
                      </span>
                    )}
                  </div>
                </TableCell>
                <TableCell>
                  {doctor.account ? (
                    <span className="text-sm">{doctor.account.email}</span>
                  ) : (
                    <Badge variant="outline">{d.noLogin}</Badge>
                  )}
                </TableCell>
                <TableCell className="text-end tabular-nums">
                  <Link
                    href={`/dashboard/appointments?doctor=${doctor.id}`}
                    className="hover:underline"
                  >
                    {doctor.upcomingCount}
                  </Link>
                </TableCell>
                <TableCell>
                  <div className="flex items-center justify-end gap-1">
                    <Link
                      href={`/dashboard/availability?doctor=${doctor.id}`}
                      className="text-sm hover:underline"
                    >
                      {d.hours}
                    </Link>
                    <DoctorRowActions
                      doctorId={doctor.id}
                      doctor={{
                        name: doctor.name,
                        specialty: doctor.specialty,
                        bio: doctor.bio,
                      }}
                    />
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </>
  );
}
