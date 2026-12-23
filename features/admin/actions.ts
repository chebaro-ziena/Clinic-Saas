"use server";

import { revalidatePath } from "next/cache";
import {
  errorState,
  successState,
  validationErrorState,
  type ActionState,
} from "@/lib/actions/action-state";
import { requireAdmin } from "@/lib/auth/guards";
import { toClinicId } from "@/lib/db/tenant";
import { openGrantSchema, revokeGrantSchema } from "./schemas";
import * as admin from "./service";

const clinicPath = (clinicId: string) => `/admin/clinics/${clinicId}`;

/** Opens break-glass access to one clinic for the signed-in super-admin. */
export const openAccessGrantAction = async (
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> => {
  const user = await requireAdmin();
  const parsed = openGrantSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validationErrorState(parsed.error, formData);

  const clinic = await admin.getClinicForAdmin(user.id, parsed.data.clinicId);
  if (!clinic) return errorState("This clinic no longer exists.");

  const grant = await admin.openAccessGrant(user.id, {
    ...parsed.data,
    clinicId: toClinicId(clinic.id),
  });
  revalidatePath(clinicPath(clinic.id));
  return successState(
    `Access to ${clinic.name} open until ${grant.expiresAt.toISOString().slice(11, 16)} UTC.`,
  );
};

/** Ends the admin's own grant before it expires. */
export const revokeAccessGrantAction = async (
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> => {
  const user = await requireAdmin();
  const parsed = revokeGrantSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return errorState("This grant no longer exists.");

  await admin.revokeAccessGrant(
    user.id,
    toClinicId(parsed.data.clinicId),
    parsed.data.grantId,
  );
  revalidatePath(clinicPath(parsed.data.clinicId));
  return successState("Access ended.");
};
