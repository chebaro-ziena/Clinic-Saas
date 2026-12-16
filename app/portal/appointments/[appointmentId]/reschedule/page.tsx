import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { buttonVariants } from "@/components/ui/button";
import { ACTIVE_STATUSES } from "@/features/appointments/status";
import {
  BOOKING_WINDOW_DAYS,
  localDateSchema,
} from "@/features/booking/schemas";
import { bookingWindow, getAvailableSlots } from "@/features/booking/service";
import { RescheduleForm } from "@/features/portal/components/reschedule-form";
import {
  getOwnedAppointment,
  TOO_LATE_MESSAGE,
} from "@/features/portal/service";
import { getSessionUser } from "@/lib/auth/guards";
import { canPatientChange } from "@/lib/scheduling/patient-policy";
import { addLocalDays } from "@/lib/scheduling/slots";
import {
  formatInTimeZone,
  formatLocalDateLabel,
  formatTimeInZone,
} from "@/lib/scheduling/timezone";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Reschedule appointment" };

const single = (value: string | string[] | undefined) =>
  Array.isArray(value) ? value[0] : value;

export default async function ReschedulePage({
  params,
  searchParams,
}: PageProps<"/portal/appointments/[appointmentId]/reschedule">) {
  const { appointmentId } = await params;
  const user = await getSessionUser();
  if (!user?.email) {
    redirect(
      `/sign-in?callbackUrl=${encodeURIComponent(`/portal/appointments/${appointmentId}/reschedule`)}`,
    );
  }
  const query = await searchParams;
  const appointment = await getOwnedAppointment(user.id, appointmentId);
  if (!appointment) notFound();

  const { clinic, service, doctor } = appointment;
  const timeZone = clinic.timezone;
  const now = new Date();
  const base = `/portal/appointments/${appointment.id}/reschedule`;
  const back = (
    <Link href="/portal" className={buttonVariants({ variant: "outline" })}>
      Back to my appointments
    </Link>
  );

  const movable =
    ACTIVE_STATUSES.some((status) => status === appointment.status) &&
    canPatientChange(appointment.startsAt, now);
  if (!movable) {
    return (
      <>
        <PageHeader title="Reschedule" description={TOO_LATE_MESSAGE} />
        <div>{back}</div>
      </>
    );
  }

  const range = bookingWindow(timeZone, now);
  const days = Array.from({ length: BOOKING_WINDOW_DAYS }, (_, index) =>
    addLocalDays(range.first, index),
  );
  const parsedDate = localDateSchema.safeParse(single(query.date));
  const date = parsedDate.success ? parsedDate.data : undefined;
  const slots = date
    ? await getAvailableSlots({
        clinicId: appointment.clinicId,
        timeZone,
        doctorId: appointment.doctorId,
        durationMinutes: service.durationMinutes,
        date,
        now,
      })
    : [];
  const time = single(query.time);
  const selected = slots.find((slot) => slot.toISOString() === time);

  return (
    <>
      <PageHeader
        title={`Reschedule ${service.name}`}
        description={`Now: ${formatInTimeZone(appointment.startsAt, timeZone)} with ${doctor.name} at ${clinic.name}. Times are in ${timeZone}.`}
      />

      <nav aria-label="Days">
        <ul className="flex flex-wrap gap-2">
          {days.map((day) => (
            <li key={day}>
              <Link
                href={`${base}?date=${day}`}
                aria-current={day === date ? "true" : undefined}
                className={cn(
                  buttonVariants({
                    variant: day === date ? "default" : "outline",
                    size: "sm",
                  }),
                )}
              >
                {formatLocalDateLabel(day)}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {date && (
        <section className="flex flex-col gap-2">
          <h2 className="font-semibold">{formatLocalDateLabel(date)}</h2>
          {slots.length === 0 ? (
            <p className="text-muted-foreground text-sm">
              No free times on this day. Try another one.
            </p>
          ) : (
            <ul className="flex flex-wrap gap-2" aria-label="Times">
              {slots.map((slot) => {
                const iso = slot.toISOString();
                return (
                  <li key={iso}>
                    <Link
                      href={`${base}?date=${date}&time=${encodeURIComponent(iso)}`}
                      aria-current={iso === time ? "true" : undefined}
                      className={buttonVariants({
                        variant: iso === time ? "default" : "outline",
                        size: "sm",
                      })}
                    >
                      {formatTimeInZone(slot, timeZone)}
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      {selected && (
        <RescheduleForm
          key={selected.toISOString()}
          appointmentId={appointment.id}
          startsAt={selected.toISOString()}
          label={formatInTimeZone(selected, timeZone)}
        />
      )}
      <div>{back}</div>
    </>
  );
}
