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

  return (
    <>
      <PageHeader
        title="Doctors"
        description="Everyone patients can book. Invite a doctor from Team to give them their own login."
        actions={
          <DoctorDialog
            title="New doctor"
            description="Patients pick a doctor when they book. Set their hours on the Availability page."
            trigger={
              <Button>
                <PlusIcon /> Add doctor
              </Button>
            }
            action={createDoctorAction}
            submitLabel="Add doctor"
          />
        }
      />
      <div className="rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Doctor</TableHead>
              <TableHead>Login</TableHead>
              <TableHead className="text-right">Upcoming</TableHead>
              <TableHead className="sr-only">Actions</TableHead>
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
                    <Badge variant="outline">No login</Badge>
                  )}
                </TableCell>
                <TableCell className="text-right tabular-nums">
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
                      Hours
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
