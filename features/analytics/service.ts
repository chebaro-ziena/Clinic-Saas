import "server-only";
import { notDeleted, withTenant, type ClinicId } from "@/lib/db/tenant";
import { localDateSpanToUtc, type LocalDate } from "@/lib/scheduling/slots";
import { summarizeAppointments, type ClinicMetrics } from "./metrics";

export type ClinicAnalytics = ClinicMetrics & {
  serviceNames: Record<string, string>;
  doctorNames: Record<string, string>;
};

/**
 * Metrics for the clinic's local dates `dates` (oldest first). Reads use the
 * `(clinicId, startsAt)` and `(clinicId, patientId, startsAt)` partial indexes.
 */
export const getClinicAnalytics = (
  clinicId: ClinicId,
  { dates, timeZone }: { dates: readonly LocalDate[]; timeZone: string },
): Promise<ClinicAnalytics> =>
  withTenant({ clinicId }, async (tx) => {
    const first = dates[0];
    const last = dates.at(-1);
    if (!first || !last) throw new Error("Analytics range is empty");
    const span = localDateSpanToUtc(first, last, timeZone);

    const appointments = await tx.appointment.findMany({
      where: {
        clinicId,
        startsAt: { gte: span.startsAt, lt: span.endsAt },
        ...notDeleted,
      },
      select: {
        status: true,
        startsAt: true,
        serviceId: true,
        doctorId: true,
        patientId: true,
      },
    });
    const patientIds = [...new Set(appointments.map((row) => row.patientId))];
    const firsts =
      patientIds.length === 0
        ? []
        : await tx.appointment.groupBy({
            by: ["patientId"],
            where: {
              clinicId,
              patientId: { in: patientIds },
              status: { not: "CANCELLED" },
              ...notDeleted,
            },
            _min: { startsAt: true },
          });
    // Names include removed services and doctors: past appointments keep them.
    const services = await tx.service.findMany({
      where: { clinicId },
      select: { id: true, name: true, priceCents: true },
    });
    const doctors = await tx.doctor.findMany({
      where: { clinicId },
      select: { id: true, name: true },
    });

    const firstVisits = new Map<string, Date>();
    for (const { patientId, _min } of firsts) {
      if (_min.startsAt) firstVisits.set(patientId, _min.startsAt);
    }
    return {
      ...summarizeAppointments({
        appointments,
        firstVisits,
        priceCents: new Map(services.map((s) => [s.id, s.priceCents])),
        dates,
        timeZone,
      }),
      serviceNames: Object.fromEntries(services.map((s) => [s.id, s.name])),
      doctorNames: Object.fromEntries(doctors.map((d) => [d.id, d.name])),
    };
  });
