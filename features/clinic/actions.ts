"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  errorState,
  successState,
  validationErrorState,
  type ActionState,
} from "@/lib/actions/action-state";
import {
  getActiveMembership,
  requirePermission,
  requireUser,
} from "@/lib/auth/guards";
import { clinicSettingsSchema, onboardingSchema } from "./schemas";
import {
  createClinicForUser,
  SlugTakenError,
  updateClinicSettings,
} from "./service";

const slugTakenState = (formData: FormData): ActionState =>
  errorState("Please fix the highlighted fields.", {
    fieldErrors: { slug: ["This address is already taken."] },
    formData,
  });

export const createClinicAction = async (
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> => {
  const user = await requireUser();
  if (await getActiveMembership(user.id)) redirect("/dashboard");

  const parsed = onboardingSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validationErrorState(parsed.error, formData);

  try {
    await createClinicForUser(user.id, parsed.data);
  } catch (error) {
    if (error instanceof SlugTakenError) return slugTakenState(formData);
    throw error;
  }
  redirect("/dashboard");
};

export const updateClinicSettingsAction = async (
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> => {
  const member = await requirePermission("clinic.manage");

  const parsed = clinicSettingsSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validationErrorState(parsed.error, formData);

  try {
    await updateClinicSettings(member, parsed.data);
  } catch (error) {
    if (error instanceof SlugTakenError) return slugTakenState(formData);
    throw error;
  }
  revalidatePath("/dashboard", "layout");
  return successState("Clinic settings saved.");
};
