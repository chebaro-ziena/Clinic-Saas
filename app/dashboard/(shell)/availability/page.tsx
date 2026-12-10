import { PageHeader } from "@/components/layout/page-header";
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
  getManagedDoctor,
  getWeeklySchedule,
  listUpcomingTimeOff,
} from "@/features/availability/service";
import { requireClinicMember } from "@/lib/auth/guards";
import { formatInTimeZone } from "@/lib/scheduling/timezone";

export default async function AvailabilityPage() {
  const member = await requireClinicMember(["OWNER", "DOCTOR"]);
  const doctor = await getManagedDoctor(member);
  const { timezone } = member.clinic;

  if (!doctor) {
    return (
      <PageHeader
        title="Availability"
        description="No doctor profile found for this clinic."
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
      <Card>
        <CardHeader>
          <CardTitle>Weekly working hours</CardTitle>
          <CardDescription>
            Patients can only book inside these hours.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <WeeklyScheduleEditor initialSchedule={schedule} />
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
          <TimeOffForm timezone={timezone} />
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
