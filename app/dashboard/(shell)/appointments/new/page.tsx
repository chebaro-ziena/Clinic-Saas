import { getMessages } from "@/lib/i18n/server";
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
  const { t } = await getMessages();
  const ap = t.dash.appointments;

  return (
    <>
      <PageHeader title={ap.new} description={ap.newDescription} />
      {clinic ? (
        <BookingFlow
          clinic={clinic}
          basePath="/dashboard/appointments/new"
          action={staffBookAppointmentAction}
          detailsTitle={ap.patientDetails}
          selection={{
            service: single(query.service),
            doctor: single(query.doctor),
            date: single(query.date),
            time: single(query.time),
          }}
        />
      ) : (
        <p className="text-muted-foreground text-sm">{ap.noDoctor}</p>
      )}
    </>
  );
}
