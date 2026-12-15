import { PageHeader } from "@/components/layout/page-header";
import { staffBookAppointmentAction } from "@/features/appointments/actions";
import { BookingFlow } from "@/features/booking/components/booking-flow";
import { getPublicClinic } from "@/features/booking/service";
import { requirePermission } from "@/lib/auth/guards";

const single = (value: string | string[] | undefined) =>
  typeof value === "string" ? value : undefined;

export default async function NewAppointmentPage({
  searchParams,
}: PageProps<"/dashboard/appointments/new">) {
  const member = await requirePermission("appointments.book");
  const query = await searchParams;
  const clinic = await getPublicClinic(member.clinic.slug);

  return (
    <>
      <PageHeader
        title="New appointment"
        description="Book for a patient who called or walked in. The same free times as online booking apply."
      />
      {clinic ? (
        <BookingFlow
          clinic={clinic}
          basePath="/dashboard/appointments/new"
          action={staffBookAppointmentAction}
          detailsTitle="Patient details"
          selection={{
            service: single(query.service),
            doctor: single(query.doctor),
            date: single(query.date),
            time: single(query.time),
          }}
        />
      ) : (
        <p className="text-muted-foreground text-sm">
          Your clinic has no doctor profile yet.
        </p>
      )}
    </>
  );
}
