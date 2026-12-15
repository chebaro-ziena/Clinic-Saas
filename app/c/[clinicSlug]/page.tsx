import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { bookAppointmentAction } from "@/features/booking/actions";
import { BookingFlow } from "@/features/booking/components/booking-flow";
import { connection } from "next/server";
import { getPublicClinic } from "@/features/booking/service";

const single = (value: string | string[] | undefined) =>
  typeof value === "string" ? value : undefined;

export const generateMetadata = async ({
  params,
}: PageProps<"/c/[clinicSlug]">): Promise<Metadata> => {
  const { clinicSlug } = await params;
  await connection(); // per-request data: opt out of prerendering first
  const clinic = await getPublicClinic(clinicSlug);
  return clinic
    ? {
        title: `Book an appointment, ${clinic.name}`,
        description: `Book online at ${clinic.name}.`,
      }
    : { title: "Clinic not found" };
};

export default async function PublicBookingPage({
  params,
  searchParams,
}: PageProps<"/c/[clinicSlug]">) {
  const { clinicSlug } = await params;
  const query = await searchParams;
  await connection(); // per-request data: opt out of prerendering first
  const clinic = await getPublicClinic(clinicSlug);
  if (!clinic) notFound();

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 p-4 sm:p-8">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold text-balance">{clinic.name}</h1>
        <p className="text-muted-foreground text-sm">
          {clinic.doctors.map((doctor) => doctor.name).join(", ")}
          {clinic.address && ` · ${clinic.address}`}
        </p>
      </header>
      <BookingFlow
        clinic={clinic}
        basePath={`/c/${clinic.slug}`}
        action={bookAppointmentAction.bind(null, clinic.slug)}
        selection={{
          service: single(query.service),
          doctor: single(query.doctor),
          date: single(query.date),
          time: single(query.time),
        }}
      />
    </main>
  );
}
