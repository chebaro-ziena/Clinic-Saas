import { getMessages } from "@/lib/i18n/server";
import { translateMessage } from "@/lib/i18n/translate";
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

export const generateMetadata = async (): Promise<Metadata> => ({
  title: (await getMessages()).t.meta.reschedule,
});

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
  const { locale, t } = await getMessages();
  const timeZone = clinic.timezone;
  const now = new Date();
  const base = `/portal/appointments/${appointment.id}/reschedule`;
  const back = (
    <Link href="/portal" className={buttonVariants({ variant: "outline" })}>
      {t.portal.back}
    </Link>
  );

  const movable =
    ACTIVE_STATUSES.some((status) => status === appointment.status) &&
    canPatientChange(appointment.startsAt, now);
  if (!movable) {
    return (
      <>
        <PageHeader
          title={t.portal.reschedule}
          description={translateMessage(TOO_LATE_MESSAGE, locale)}
        />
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
        title={t.portal.rescheduleTitle(service.name)}
        description={t.portal.rescheduleNow(
          formatInTimeZone(appointment.startsAt, timeZone, locale),
          doctor.name,
          clinic.name,
          timeZone,
        )}
      />

      <nav aria-label={t.booking.days}>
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
                {formatLocalDateLabel(day, locale)}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {date && (
        <section className="flex flex-col gap-2">
          <h2 className="font-semibold">
            {formatLocalDateLabel(date, locale)}
          </h2>
          {slots.length === 0 ? (
            <p className="text-muted-foreground text-sm">
              {t.portal.noTimesDay}
            </p>
          ) : (
            <ul className="flex flex-wrap gap-2" aria-label={t.portal.times}>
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
          labels={{
            submit: t.portal.moveTo(
              formatInTimeZone(selected, timeZone, locale),
            ),
            pending: t.portal.moving,
          }}
        />
      )}
      <div>{back}</div>
    </>
  );
}
