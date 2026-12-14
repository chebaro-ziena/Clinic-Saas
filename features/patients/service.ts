import "server-only";
import { notDeleted, withTenant, type ClinicId } from "@/lib/db/tenant";

export const PATIENT_PAGE_SIZE = 50;

export type PatientListItem = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  createdAt: Date;
  appointmentCount: number;
  latestAppointmentAt: Date | null;
};

/** Patients matching `query` (name, email or phone), most recently added first. */
export const listPatients = (
  clinicId: ClinicId,
  { query = "", page = 1 }: { query?: string; page?: number } = {},
) =>
  withTenant({ clinicId }, async (tx) => {
    const term = query.trim();
    const where = {
      clinicId,
      ...notDeleted,
      ...(term && {
        OR: [
          { name: { contains: term, mode: "insensitive" as const } },
          { email: { contains: term, mode: "insensitive" as const } },
          { phone: { contains: term } },
        ],
      }),
    };
    const total = await tx.patient.count({ where });
    const patients = await tx.patient.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PATIENT_PAGE_SIZE,
      take: PATIENT_PAGE_SIZE,
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        createdAt: true,
      },
    });
    const stats = await tx.appointment.groupBy({
      by: ["patientId"],
      where: {
        clinicId,
        patientId: { in: patients.map((patient) => patient.id) },
        ...notDeleted,
      },
      _count: { _all: true },
      _max: { startsAt: true },
    });
    const statsById = new Map(stats.map((stat) => [stat.patientId, stat]));
    const items: PatientListItem[] = patients.map((patient) => {
      const stat = statsById.get(patient.id);
      return {
        ...patient,
        appointmentCount: stat?._count._all ?? 0,
        latestAppointmentAt: stat?._max.startsAt ?? null,
      };
    });
    return {
      items,
      total,
      pageCount: Math.max(1, Math.ceil(total / PATIENT_PAGE_SIZE)),
    };
  });

export const getPatient = (clinicId: ClinicId, patientId: string) =>
  withTenant({ clinicId }, (tx) =>
    tx.patient.findFirst({
      where: { id: patientId, clinicId, ...notDeleted },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        createdAt: true,
      },
    }),
  );
