import "server-only";
import { notDeleted, withTenant, type ClinicId } from "@/lib/db/tenant";
import type { ServiceInput } from "./schemas";

type TenantActor = { clinicId: ClinicId; userId: string };

const toData = (input: ServiceInput) => ({
  name: input.name,
  description: input.description,
  durationMinutes: input.durationMinutes,
  priceCents: input.price,
  active: input.active,
});

export const listServices = (clinicId: ClinicId) =>
  withTenant({ clinicId }, (tx) =>
    tx.service.findMany({
      where: { clinicId, ...notDeleted },
      orderBy: [{ active: "desc" }, { name: "asc" }],
    }),
  );

export const createService = (
  { clinicId, userId }: TenantActor,
  input: ServiceInput,
) =>
  withTenant({ clinicId, userId }, (tx) =>
    tx.service.create({ data: { clinicId, ...toData(input) } }),
  );

/** Returns false when the service does not exist in this clinic (or was deleted). */
export const updateService = async (
  { clinicId, userId }: TenantActor,
  serviceId: string,
  input: ServiceInput,
) => {
  const { count } = await withTenant({ clinicId, userId }, (tx) =>
    tx.service.updateMany({
      where: { id: serviceId, clinicId, ...notDeleted },
      data: toData(input),
    }),
  );
  return count === 1;
};

export const setServiceActive = async (
  { clinicId, userId }: TenantActor,
  serviceId: string,
  active: boolean,
) => {
  const { count } = await withTenant({ clinicId, userId }, (tx) =>
    tx.service.updateMany({
      where: { id: serviceId, clinicId, ...notDeleted },
      data: { active },
    }),
  );
  return count === 1;
};

/** Soft delete: past appointments keep pointing at the service. */
export const deleteService = async (
  { clinicId, userId }: TenantActor,
  serviceId: string,
) => {
  const { count } = await withTenant({ clinicId, userId }, (tx) =>
    tx.service.updateMany({
      where: { id: serviceId, clinicId, ...notDeleted },
      data: { deletedAt: new Date(), active: false },
    }),
  );
  return count === 1;
};
