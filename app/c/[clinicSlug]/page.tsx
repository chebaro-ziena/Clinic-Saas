import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { bookAppointmentAction } from "@/features/booking/actions";
import { BookingFlow } from "@/features/booking/components/booking-flow";
import { connection } from "next/server";
import { getPublicClinic } from "@/features/booking/service";
import { LocaleSwitcherSlot } from "@/components/layout/locale-switcher-server";
import { appUrl } from "@/lib/app-url";
import { getMessages } from "@/lib/i18n/server";
import type { PublicClinic } from "@/features/booking/service";

const single = (value: string | string[] | undefined) =>
  typeof value === "string" ? value : undefined;

export const generateMetadata = async ({
  params,
}: PageProps<"/c/[clinicSlug]">): Promise<Metadata> => {
  const { clinicSlug } = await params;
  await connection(); // per-request data: opt out of prerendering first
  const clinic = await getPublicClinic(clinicSlug);
  const { t } = await getMessages();
  if (!clinic)
    return { title: t.meta.clinicNotFound, robots: { index: false } };
  const title = t.meta.bookTitle(clinic.name);
  const description = t.meta.bookDescription(
    clinic.name,
    clinic.doctors.map((doctor) => doctor.name).join(", "),
  );
  const path = `/c/${clinic.slug}`;
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { title, description, url: path, type: "website" },
    twitter: { card: "summary", title, description },
    // Clinics without an active plan or trial stay out of search results.
    robots: clinic.acceptingBookings ? undefined : { index: false },
  };
};

/** schema.org data for search engines; `<` is escaped so text can't close the tag. */
const clinicJsonLd = (clinic: PublicClinic) =>
  JSON.stringify({
    "@context": "https://schema.org",
    "@type": "MedicalClinic",
    name: clinic.name,
    url: `${appUrl()}/c/${clinic.slug}`,
    ...(clinic.address && { address: clinic.address }),
    ...(clinic.phone && { telephone: clinic.phone }),
    ...(clinic.services.length > 0 && {
      availableService: clinic.services.map((service) => ({
        "@type": "MedicalProcedure",
        name: service.name,
      })),
    }),
  }).replace(/</g, "\\u003c");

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
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: clinicJsonLd(clinic) }}
      />
      <div className="flex justify-end">
        <LocaleSwitcherSlot />
      </div>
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
