import Link from "next/link";
import { PageHeader } from "@/components/layout/page-header";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { RemoveTimeOffButton } from "@/features/availability/components/remove-time-off-button";
import { TimeOffForm } from "@/features/availability/components/time-off-form";
import { WeeklyScheduleEditor } from "@/features/availability/components/weekly-schedule-editor";
import {
  getWeeklySchedule,
  listUpcomingTimeOff,
} from "@/features/availability/service";
import { listDoctors } from "@/features/doctors/service";
import { requireClinicMember } from "@/lib/auth/guards";
import { canManageSchedule } from "@/lib/auth/permissions";
import { formatInTimeZone } from "@/lib/scheduling/timezone";

export default async function AvailabilityPage({
  searchParams,
}: PageProps<"/dashboard/availability">) {
  const member = await requireClinicMember();
  const { doctor: requested } = await searchParams;
  const { timezone } = member.clinic;
  // Owners and staff edit any doctor; doctors only themselves.
  const doctors = (await listDoctors(member.clinicId)).filter((item) =>
    canManageSchedule(member, item.id),
  );
  const doctor =
    doctors.find((item) => item.id === requested) ??
    doctors.find((item) => item.id === member.doctorId) ??
    doctors[0];

  if (!doctor) {
    return (
      <PageHeader
        title="Availability"
        description="You don't have a doctor profile in this clinic, so there is no schedule to manage."
      />
    );
  }

  const [schedule, timeOff] = await Promise.all([
    getWeeklySchedule(member.clinicId, doctor.id),
    listUpcomingTimeOff(member.clinicId, doctor.id),
  ]);

  return (
    <>
      <PageHeader
        title="Availability"
        description={`${doctor.name}'s working hours and time off, in ${timezone}.`}
      />
      {doctors.length > 1 && (
        <nav aria-label="Doctors" className="flex flex-wrap gap-1">
          {doctors.map((item) => (
            <Link
              key={item.id}
              href={`/dashboard/availability?doctor=${item.id}`}
              aria-current={item.id === doctor.id ? "page" : undefined}
              className={buttonVariants({
                variant: item.id === doctor.id ? "secondary" : "ghost",
                size: "sm",
              })}
            >
              {item.name}
            </Link>
          ))}
        </nav>
      )}
      <Card>
        <CardHeader>
          <CardTitle>Weekly working hours</CardTitle>
          <CardDescription>
            Patients can only book inside these hours.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <WeeklyScheduleEditor
            key={doctor.id}
            doctorId={doctor.id}
            initialSchedule={schedule}
          />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Time off</CardTitle>
          <CardDescription>
            Vacations, conferences, or any time you can&apos;t see patients.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-6">
          <TimeOffForm
            key={doctor.id}
            timezone={timezone}
            doctorId={doctor.id}
          />
          {timeOff.length > 0 && (
            <ul className="divide-border flex flex-col divide-y rounded-lg border">
              {timeOff.map((entry) => {
                const label = `${formatInTimeZone(entry.startsAt, timezone)} to ${formatInTimeZone(entry.endsAt, timezone)}`;
                return (
                  <li
                    key={entry.id}
                    className="flex items-center justify-between gap-4 px-4 py-3"
                  >
                    <div className="flex flex-col">
                      <span className="text-sm font-medium tabular-nums">
                        {label}
                      </span>
                      {entry.reason && (
                        <span className="text-muted-foreground text-sm">
                          {entry.reason}
                        </span>
                      )}
                    </div>
                    <RemoveTimeOffButton timeOffId={entry.id} label={label} />
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>
    </>
  );
}
