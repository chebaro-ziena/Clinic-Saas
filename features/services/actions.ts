"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  errorState,
  successState,
  validationErrorState,
  type ActionState,
} from "@/lib/actions/action-state";
import { requireClinicMember } from "@/lib/auth/guards";
import type { MembershipRole } from "@/lib/generated/prisma/client";
import { serviceSchema } from "./schemas";
import * as services from "./service";

const MANAGERS: readonly MembershipRole[] = ["OWNER", "STAFF"];
const idSchema = z.cuid();
const SERVICES_PATH = "/dashboard/services";
const notFound = errorState("This service no longer exists.");

export const createServiceAction = async (
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> => {
  const member = await requireClinicMember(MANAGERS);
  const parsed = serviceSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validationErrorState(parsed.error, formData);

  await services.createService(member, parsed.data);
  revalidatePath(SERVICES_PATH);
  return successState(`"${parsed.data.name}" added.`);
};

export const updateServiceAction = async (
  serviceId: string,
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> => {
  const member = await requireClinicMember(MANAGERS);
  const parsed = serviceSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validationErrorState(parsed.error, formData);
  if (!idSchema.safeParse(serviceId).success) return notFound;

  const updated = await services.updateService(member, serviceId, parsed.data);
  revalidatePath(SERVICES_PATH);
  return updated ? successState("Service updated.") : notFound;
};

export const setServiceActiveAction = async (
  serviceId: string,
  active: boolean,
): Promise<ActionState> => {
  const member = await requireClinicMember(MANAGERS);
  if (!idSchema.safeParse(serviceId).success) return notFound;

  const updated = await services.setServiceActive(member, serviceId, active);
  revalidatePath(SERVICES_PATH);
  if (!updated) return notFound;
  return successState(
    active ? "Service is now bookable." : "Service hidden from booking.",
  );
};

export const deleteServiceAction = async (
  serviceId: string,
): Promise<ActionState> => {
  const member = await requireClinicMember(MANAGERS);
  if (!idSchema.safeParse(serviceId).success) return notFound;

  const deleted = await services.deleteService(member, serviceId);
  revalidatePath(SERVICES_PATH);
  return deleted ? successState("Service deleted.") : notFound;
};
