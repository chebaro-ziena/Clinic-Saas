"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  errorState,
  successState,
  validationErrorState,
  type ActionState,
} from "@/lib/actions/action-state";
import { requirePermission } from "@/lib/auth/guards";
import { limitsOf } from "@/lib/billing/access";
import { doctorLimitMessage } from "@/lib/billing/limits";
import { doctorSchema } from "./schemas";
import * as doctors from "./service";

const idSchema = z.cuid();
const notFound = errorState("This doctor no longer exists.");

const revalidate = () => revalidatePath("/dashboard", "layout");

export const createDoctorAction = async (
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> => {
  const member = await requirePermission("doctors.manage");
  const parsed = doctorSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validationErrorState(parsed.error, formData);

  const limits = limitsOf(member.billing);
  const result = await doctors.createDoctor(member, parsed.data, limits);
  if (!result.ok) return errorState(doctorLimitMessage(limits), { formData });
  revalidate();
  return successState(
    `${parsed.data.name} added. Set their working hours so patients can book.`,
  );
};

export const updateDoctorAction = async (
  doctorId: string,
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> => {
  const member = await requirePermission("doctors.manage");
  const parsed = doctorSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validationErrorState(parsed.error, formData);
  if (!idSchema.safeParse(doctorId).success) return notFound;

  const updated = await doctors.updateDoctor(member, doctorId, parsed.data);
  revalidate();
  return updated ? successState("Doctor updated.") : notFound;
};

export const removeDoctorAction = async (
  doctorId: string,
): Promise<ActionState> => {
  const member = await requirePermission("doctors.manage");
  if (!idSchema.safeParse(doctorId).success) return notFound;

  const result = await doctors.removeDoctor(member, doctorId);
  revalidate();
  if (result.ok) return successState("Doctor removed from booking.");
  if (result.reason === "has_upcoming") {
    return errorState(
      `This doctor still has ${result.count} upcoming appointment${result.count === 1 ? "" : "s"}. Cancel them first.`,
    );
  }
  if (result.reason === "last_doctor") {
    return errorState("A clinic needs at least one doctor.");
  }
  return notFound;
};
