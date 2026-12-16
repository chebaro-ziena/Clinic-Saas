import { getMessages } from "@/lib/i18n/server";
import { ArrowLeftIcon } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { PageHeader } from "@/components/layout/page-header";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { StatusActions } from "@/features/appointments/components/status-actions";
import { StatusBadge } from "@/features/appointments/components/status-badge";
import { listPatientAppointments } from "@/features/appointments/service";
import { nextStatuses } from "@/features/appointments/status";
import { getPatient } from "@/features/patients/service";
import { requirePermission } from "@/lib/auth/guards";
import { canManageAppointment } from "@/lib/auth/permissions";
import { formatDateInZone, formatInTimeZone } from "@/lib/scheduling/timezone";

export default async function PatientPage({
  params,
}: PageProps<"/dashboard/patients/[patientId]">) {
  const member = await requirePermission("patients.view");
  const { patientId } = await params;
  if (!z.cuid().safeParse(patientId).success) notFound();

  const patient = await getPatient(member.clinicId, patientId);
  if (!patient) notFound();
  const appointments = await listPatientAppointments(
    member.clinicId,
    patientId,
  );
  const timeZone = member.clinic.timezone;
  const now = new Date();
  const { locale, t } = await getMessages();
  const pt = t.dash.patients;
  const counts = {
    total: appointments.length,
    completed: appointments.filter((item) => item.status === "COMPLETED")
      .length,
    noShow: appointments.filter((item) => item.status === "NO_SHOW").length,
  };

  return (
    <>
      <Link
        href="/dashboard/patients"
        className={buttonVariants({
          variant: "ghost",
          size: "sm",
          className: "self-start",
        })}
      >
        <ArrowLeftIcon className="rtl:rotate-180" /> {pt.title}
      </Link>
      <PageHeader
        title={patient.name}
        description={pt.since(
          formatDateInZone(patient.createdAt, timeZone, locale),
        )}
      />
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{pt.contact}</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
              <dt className="text-muted-foreground">{t.dash.common.email}</dt>
              <dd>
                <a href={`mailto:${patient.email}`} className="hover:underline">
                  {patient.email}
                </a>
              </dd>
              <dt className="text-muted-foreground">{t.dash.common.phone}</dt>
              <dd>
                {patient.phone ? (
                  <a href={`tel:${patient.phone}`} className="hover:underline">
                    {patient.phone}
                  </a>
                ) : (
                  "—"
                )}
              </dd>
            </dl>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>{pt.history}</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid grid-cols-3 gap-2 text-center">
              {[
                [pt.appointments, counts.total],
                [pt.completed, counts.completed],
                [pt.noShows, counts.noShow],
              ].map(([label, value]) => (
                <div key={label} className="flex flex-col">
                  <dd className="text-2xl font-semibold tabular-nums">
                    {value}
                  </dd>
                  <dt className="text-muted-foreground text-xs">{label}</dt>
                </div>
              ))}
            </dl>
          </CardContent>
        </Card>
      </div>
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-medium">{pt.appointments}</h2>
        {appointments.length === 0 ? (
          <p className="text-muted-foreground text-sm">{pt.noAppointments}</p>
        ) : (
          <div className="rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{pt.when}</TableHead>
                  <TableHead>{pt.service}</TableHead>
                  <TableHead>{pt.doctor}</TableHead>
                  <TableHead>{pt.status}</TableHead>
                  <TableHead className="sr-only">
                    {t.dash.common.actions}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {appointments.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="tabular-nums">
                      {formatInTimeZone(item.startsAt, timeZone, locale)}
                    </TableCell>
                    <TableCell>{item.service.name}</TableCell>
                    <TableCell>{item.doctor.name}</TableCell>
                    <TableCell>
                      <StatusBadge status={item.status} locale={locale} />
                    </TableCell>
                    <TableCell>
                      <StatusActions
                        appointmentId={item.id}
                        current={item.status}
                        patientName={patient.name}
                        options={
                          canManageAppointment(member, item.doctor.id)
                            ? nextStatuses(item.status, item.startsAt, now)
                            : []
                        }
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </section>
    </>
  );
}
