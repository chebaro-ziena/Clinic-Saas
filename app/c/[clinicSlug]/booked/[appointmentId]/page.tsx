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

export const metadata = {
  title: "Booking confirmed",
  robots: { index: false },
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

  return (
    <main className="flex flex-1 items-start justify-center p-4 sm:p-10">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CheckCircle2Icon className="text-primary size-8" aria-hidden />
          <CardTitle className="text-xl">You&apos;re booked</CardTitle>
          <CardDescription>
            We sent a confirmation with a calendar invite to your email.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
            <dt className="text-muted-foreground">Clinic</dt>
            <dd>{clinic.name}</dd>
            <dt className="text-muted-foreground">Service</dt>
            <dd>{booking.service.name}</dd>
            <dt className="text-muted-foreground">With</dt>
            <dd>{booking.doctor.name}</dd>
            <dt className="text-muted-foreground">When</dt>
            <dd className="tabular-nums">
              {formatInTimeZone(booking.startsAt, clinic.timezone)} (
              {clinic.timezone})
            </dd>
            {clinic.address && (
              <>
                <dt className="text-muted-foreground">Where</dt>
                <dd>{clinic.address}</dd>
              </>
            )}
          </dl>
          <p className="text-muted-foreground text-sm">
            Need to change it? Sign in to{" "}
            <Link href="/portal" className="underline">
              My appointments
            </Link>{" "}
            with the email you booked with to cancel or reschedule, up to 24
            hours before.
          </p>
          <Link
            href={`/c/${clinic.slug}`}
            className={buttonVariants({ variant: "outline" })}
          >
            Book another appointment
          </Link>
        </CardContent>
      </Card>
    </main>
  );
}
