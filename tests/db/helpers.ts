import { randomUUID } from "node:crypto";
import { withSystem, toClinicId, type ClinicId } from "@/lib/db/tenant";

export type Fixture = {
  clinicId: ClinicId;
  doctorId: string;
  serviceId: string;
  patientId: string;
};

export const unique = (prefix: string) =>
  `${prefix}-${randomUUID().slice(0, 8)}`;

/** Creates a clinic with one doctor, service and patient (as the system). */
export const createClinicFixture = (): Promise<Fixture> =>
  withSystem(async (tx) => {
    const clinic = await tx.clinic.create({
      data: { name: "Test clinic", slug: unique("clinic") },
    });
    const doctor = await tx.doctor.create({
      data: { clinicId: clinic.id, name: "Dr Test" },
    });
    const service = await tx.service.create({
      data: { clinicId: clinic.id, name: "Checkup", durationMinutes: 30 },
    });
    const patient = await tx.patient.create({
      data: { clinicId: clinic.id, name: "Pat", email: `${unique("p")}@x.io` },
    });
    return {
      clinicId: toClinicId(clinic.id),
      doctorId: doctor.id,
      serviceId: service.id,
      patientId: patient.id,
    };
  });

export const at = (iso: string) => new Date(`${iso}Z`);
