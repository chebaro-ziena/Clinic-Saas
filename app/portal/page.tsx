import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { buttonVariants } from "@/components/ui/button";
import { StatusBadge } from "@/features/appointments/components/status-badge";
import { ACTIVE_STATUSES } from "@/features/appointments/status";
import { CancelAppointmentButton } from "@/features/portal/components/cancel-appointment-button";
import {
  linkPatientRecords,
  listPortalAppointments,
  type PortalAppointment,
} from "@/features/portal/service";
import { getSessionUser } from "@/lib/auth/guards";
import { PATIENT_CHANGE_NOTICE_HOURS } from "@/lib/scheduling/patient-policy";
import { formatInTimeZone } from "@/lib/scheduling/timezone";

export const metadata: Metadata = { title: "My appointments" };

const AppointmentRow = ({ item }: { item: PortalAppointment }) => {
  const when = formatInTimeZone(item.startsAt, item.clinic.timezone);
  return (
    <li className="flex flex-col gap-3 rounded-lg border p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-2 font-medium">
          {item.service.name} <StatusBadge status={item.status} />
        </div>
        <div className="text-sm">
          {when}{" "}
          <span className="text-muted-foreground">
            ({item.clinic.timezone})
          </span>
        </div>
        <div className="text-muted-foreground text-sm">
          {item.doctor.name} · {item.clinic.name}
          {item.clinic.phone ? ` · ${item.clinic.phone}` : ""}
        </div>
      </div>
      {item.canChange ? (
        <div className="flex gap-2">
          <Link
            href={`/portal/appointments/${item.id}/reschedule`}
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            Reschedule
          </Link>
          <CancelAppointmentButton
            appointmentId={item.id}
            status={item.status}
            label={`${item.service.name} on ${when}`}
          />
        </div>
      ) : (
        <Link
          href={`/c/${item.clinic.slug}`}
          className={buttonVariants({ variant: "ghost", size: "sm" })}
        >
          Book again
        </Link>
      )}
    </li>
  );
};

export default async function PortalPage({
  searchParams,
}: PageProps<"/portal">) {
  const user = await getSessionUser();
  if (!user?.email) redirect("/sign-in?callbackUrl=/portal");
  const { moved } = await searchParams;

  await linkPatientRecords({ id: user.id, email: user.email });
  const items = await listPortalAppointments(user.id);
  const now = new Date();
  const isUpcoming = (item: PortalAppointment) =>
    item.endsAt > now &&
    ACTIVE_STATUSES.some((status) => status === item.status);
  const upcoming = items.filter(isUpcoming).reverse();
  const past = items.filter((item) => !isUpcoming(item));

  return (
    <>
      <PageHeader
        title="My appointments"
        description={`Appointments booked with ${user.email}. You can cancel or reschedule online until ${PATIENT_CHANGE_NOTICE_HOURS} hours before; after that, please call the clinic.`}
      />
      {moved && (
        <p role="status" className="bg-muted/40 rounded-lg border p-4 text-sm">
          Your appointment was moved. We emailed you the new time.
        </p>
      )}

      <section className="flex flex-col gap-3">
        <h2 className="font-semibold">Upcoming</h2>
        {upcoming.length === 0 ? (
          <p className="text-muted-foreground rounded-lg border border-dashed p-8 text-center text-sm">
            No upcoming appointments. Appointments show up here when you book
            with {user.email}.
          </p>
        ) : (
          <ul className="flex flex-col gap-3">
            {upcoming.map((item) => (
              <AppointmentRow key={item.id} item={item} />
            ))}
          </ul>
        )}
      </section>

      {past.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="font-semibold">Past and cancelled</h2>
          <ul className="flex flex-col gap-3">
            {past.map((item) => (
              <AppointmentRow key={item.id} item={item} />
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
