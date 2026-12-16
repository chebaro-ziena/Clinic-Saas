import { randomUUID } from "node:crypto";
import Link from "next/link";
import type { ReactNode } from "react";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatPrice } from "@/features/services/schemas";
import { getMessages } from "@/lib/i18n/server";
import { cn } from "@/lib/utils";
import { addLocalDays } from "@/lib/scheduling/slots";
import {
  formatInTimeZone,
  formatLocalDateLabel,
  formatTimeInZone,
} from "@/lib/scheduling/timezone";
import type { ActionState } from "@/lib/actions/action-state";
import { BOOKING_WINDOW_DAYS, localDateSchema } from "../schemas";
import {
  bookingWindow,
  getAvailableSlots,
  type PublicClinic,
} from "../service";
import { BookingForm } from "./booking-form";

type Selection = {
  service?: string;
  doctor?: string;
  date?: string;
  time?: string;
};

type BookingFlowProps = {
  clinic: PublicClinic;
  selection: Selection;
  /** Page the step links point to, e.g. `/c/<slug>`. */
  basePath: string;
  action: (previous: ActionState, formData: FormData) => Promise<ActionState>;
  detailsTitle?: string;
};

const hrefFor = (basePath: string, params: Selection) => {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value) query.set(key, value);
  }
  return `${basePath}?${query.toString()}`;
};

const Step = ({
  number,
  title,
  children,
}: {
  number: number;
  title: string;
  children: ReactNode;
}) => (
  <Card>
    <CardHeader>
      <CardTitle
        role="heading"
        aria-level={2}
        className="flex items-center gap-2 text-base"
      >
        <span
          aria-hidden
          className="bg-primary text-primary-foreground flex size-6 items-center justify-center rounded-full text-xs tabular-nums"
        >
          {number}
        </span>
        {title}
      </CardTitle>
    </CardHeader>
    <CardContent>{children}</CardContent>
  </Card>
);

/**
 * Server-rendered booking steps driven by the URL (?service, ?doctor, ?date,
 * ?time), so every step is linkable and works without client JavaScript.
 * The doctor step is skipped when the clinic has a single doctor.
 */
export const BookingFlow = async ({
  clinic,
  selection,
  basePath,
  action,
  detailsTitle,
}: BookingFlowProps) => {
  const { locale, t } = await getMessages();
  const service = clinic.services.find((item) => item.id === selection.service);
  const onlyDoctor =
    clinic.doctors.length === 1 ? clinic.doctors[0] : undefined;
  const doctor =
    onlyDoctor ?? clinic.doctors.find((item) => item.id === selection.doctor);
  const chooseDoctor = clinic.doctors.length > 1;
  const timeStep = chooseDoctor ? 3 : 2;
  const range = bookingWindow(clinic.timezone);
  const parsedDate = localDateSchema.safeParse(selection.date);
  const date =
    parsedDate.success &&
    parsedDate.data >= range.first &&
    parsedDate.data <= range.last
      ? parsedDate.data
      : range.first;

  const slots =
    service && doctor
      ? await getAvailableSlots({
          clinicId: clinic.id,
          timeZone: clinic.timezone,
          doctorId: doctor.id,
          durationMinutes: service.durationMinutes,
          date,
          now: new Date(),
        })
      : [];
  const selectedSlot = slots.find(
    (slot) => slot.toISOString() === selection.time,
  );
  const days = Array.from({ length: BOOKING_WINDOW_DAYS }, (_, index) =>
    addLocalDays(range.first, index),
  );

  if (!clinic.acceptingBookings) {
    return (
      <p className="text-muted-foreground rounded-lg border border-dashed p-10 text-center text-sm">
        {t.booking.notAccepting}
      </p>
    );
  }

  if (clinic.services.length === 0 || clinic.doctors.length === 0) {
    return (
      <p className="text-muted-foreground rounded-lg border border-dashed p-10 text-center text-sm">
        {t.booking.noServices}
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <Step number={1} title={t.booking.chooseService}>
        <ul className="grid gap-2 sm:grid-cols-2">
          {clinic.services.map((item) => {
            const selected = item.id === service?.id;
            return (
              <li key={item.id}>
                <Link
                  href={hrefFor(basePath, {
                    service: item.id,
                    doctor: doctor?.id,
                    date,
                  })}
                  aria-current={selected ? "true" : undefined}
                  scroll={false}
                  className={cn(
                    "hover:bg-muted flex h-full flex-col gap-1 rounded-lg border p-3 text-sm transition-colors",
                    selected && "border-primary ring-primary ring-1",
                  )}
                >
                  <span className="font-medium">{item.name}</span>
                  <span className="text-muted-foreground tabular-nums">
                    {t.common.minutes(item.durationMinutes)}
                    {item.priceCents > 0 &&
                      ` · ${formatPrice(item.priceCents)}`}
                  </span>
                  {item.description && (
                    <span className="text-muted-foreground line-clamp-2">
                      {item.description}
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      </Step>

      {service && chooseDoctor && (
        <Step number={2} title={t.booking.chooseDoctor}>
          <ul className="grid gap-2 sm:grid-cols-2">
            {clinic.doctors.map((item) => {
              const selected = item.id === doctor?.id;
              return (
                <li key={item.id}>
                  <Link
                    href={hrefFor(basePath, {
                      service: service.id,
                      doctor: item.id,
                      date,
                    })}
                    aria-current={selected ? "true" : undefined}
                    scroll={false}
                    className={cn(
                      "hover:bg-muted flex h-full flex-col gap-1 rounded-lg border p-3 text-sm transition-colors",
                      selected && "border-primary ring-primary ring-1",
                    )}
                  >
                    <span className="font-medium">{item.name}</span>
                    {item.specialty && (
                      <span className="text-muted-foreground">
                        {item.specialty}
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </Step>
      )}

      {service && doctor && (
        <Step number={timeStep} title={t.booking.pickTime}>
          <p className="text-muted-foreground mb-3 text-sm">
            {t.booking.timezoneNote(clinic.timezone)}
          </p>
          <nav
            aria-label={t.booking.days}
            className="-mx-1 mb-4 overflow-x-auto pb-2"
          >
            <ul className="flex gap-2 px-1">
              {days.map((day) => (
                <li key={day}>
                  <Link
                    href={hrefFor(basePath, {
                      service: service.id,
                      doctor: doctor.id,
                      date: day,
                    })}
                    aria-current={day === date ? "date" : undefined}
                    scroll={false}
                    className={buttonVariants({
                      variant: day === date ? "default" : "outline",
                      size: "sm",
                      className: "whitespace-nowrap",
                    })}
                  >
                    {formatLocalDateLabel(day, locale)}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          {slots.length === 0 ? (
            <p className="text-muted-foreground text-sm">
              {t.booking.noTimes(formatLocalDateLabel(date, locale))}
            </p>
          ) : (
            <ul
              aria-label={t.booking.freeTimes(
                formatLocalDateLabel(date, locale),
              )}
              className="grid grid-cols-3 gap-2 sm:grid-cols-5"
            >
              {slots.map((slot) => {
                const time = slot.toISOString();
                const selected = time === selectedSlot?.toISOString();
                return (
                  <li key={time}>
                    <Link
                      href={hrefFor(basePath, {
                        service: service.id,
                        doctor: doctor.id,
                        date,
                        time,
                      })}
                      aria-current={selected ? "true" : undefined}
                      scroll={false}
                      className={buttonVariants({
                        variant: selected ? "default" : "outline",
                        size: "sm",
                        className: "w-full tabular-nums",
                      })}
                    >
                      {formatTimeInZone(slot, clinic.timezone)}
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Step>
      )}

      {service && doctor && selectedSlot && (
        <Step
          number={timeStep + 1}
          title={detailsTitle ?? t.booking.yourDetails}
        >
          <p className="mb-4 text-sm">
            {t.booking.summary(
              service.name,
              doctor.name,
              formatInTimeZone(selectedSlot, clinic.timezone, locale),
            )}
          </p>
          <BookingForm
            key={selectedSlot.toISOString()}
            action={action}
            serviceId={service.id}
            doctorId={doctor.id}
            startsAt={selectedSlot.toISOString()}
            idempotencyKey={randomUUID()}
            labels={t.booking.form}
          />
        </Step>
      )}
    </div>
  );
};
