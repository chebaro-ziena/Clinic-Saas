import type { Metadata } from "next";
import { getMessages } from "@/lib/i18n/server";
import { PATIENT_CHANGE_NOTICE_HOURS } from "@/lib/scheduling/patient-policy";
import { connection } from "next/server";
import { CheckCircle2Icon } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getBookingDetails, getPublicClinic } from "@/features/booking/service";
import { formatInTimeZone } from "@/lib/scheduling/timezone";

export const generateMetadata = async (): Promise<Metadata> => {
  await connection();
  const { t } = await getMessages();
  return { title: t.meta.booked, robots: { index: false } };
};

export default async function BookingConfirmedPage({
  params,
}: PageProps<"/c/[clinicSlug]/booked/[appointmentId]">) {
  const { clinicSlug, appointmentId } = await params;
  await connection(); // per-request data: opt out of prerendering first
  const clinic = await getPublicClinic(clinicSlug);
  if (!clinic) notFound();
  const booking = await getBookingDetails(clinic.id, appointmentId);
  if (!booking) notFound();
  const { locale, t } = await getMessages();

  return (
    <main className="flex flex-1 items-start justify-center p-4 sm:p-10">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CheckCircle2Icon className="text-primary size-8" aria-hidden />
          <CardTitle className="text-xl">{t.booked.title}</CardTitle>
          <CardDescription>{t.booked.description}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
            <dt className="text-muted-foreground">{t.booked.clinic}</dt>
            <dd>{clinic.name}</dd>
            <dt className="text-muted-foreground">{t.booked.service}</dt>
            <dd>{booking.service.name}</dd>
            <dt className="text-muted-foreground">{t.booked.with}</dt>
            <dd>{booking.doctor.name}</dd>
            <dt className="text-muted-foreground">{t.booked.when}</dt>
            <dd className="tabular-nums">
              {formatInTimeZone(booking.startsAt, clinic.timezone, locale)} (
              {clinic.timezone})
            </dd>
            {clinic.address && (
              <>
                <dt className="text-muted-foreground">{t.booked.where}</dt>
                <dd>{clinic.address}</dd>
              </>
            )}
          </dl>
          <p className="text-muted-foreground text-sm">
            {t.booked.changeBefore}{" "}
            <Link href="/portal" className="underline">
              {t.booked.changeLink}
            </Link>{" "}
            {t.booked.changeAfter(PATIENT_CHANGE_NOTICE_HOURS)}
          </p>
          <Link
            href={`/c/${clinic.slug}`}
            className={buttonVariants({ variant: "outline" })}
          >
            {t.booked.again}
          </Link>
        </CardContent>
      </Card>
    </main>
  );
}
