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
import { zonedLocalToUtc } from "@/lib/scheduling/timezone";
import { timeOffSchema, weeklyScheduleSchema } from "./schemas";
import * as availability from "./service";

const EDITORS: readonly MembershipRole[] = ["OWNER", "DOCTOR"];
const AVAILABILITY_PATH = "/dashboard/availability";
const noDoctor = errorState("No doctor profile found for this clinic.");

const requireEditor = async () => {
  const member = await requireClinicMember(EDITORS);
  const doctor = await availability.getManagedDoctor(member);
  return { member, doctor };
};

export const saveWeeklyScheduleAction = async (
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> => {
  const { member, doctor } = await requireEditor();
  if (!doctor) return noDoctor;

  const parsed = weeklyScheduleSchema.safeParse(formData.get("schedule"));
  if (!parsed.success) {
    return errorState(parsed.error.issues[0]?.message ?? "Invalid schedule.");
  }

  await availability.replaceWeeklySchedule(member, doctor.id, parsed.data);
  revalidatePath(AVAILABILITY_PATH);
  return successState("Working hours saved.");
};

export const addTimeOffAction = async (
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> => {
  const { member, doctor } = await requireEditor();
  if (!doctor) return noDoctor;

  const parsed = timeOffSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validationErrorState(parsed.error, formData);

  const { timezone } = member.clinic;
  await availability.addTimeOff(member, doctor.id, {
    startsAt: zonedLocalToUtc(parsed.data.startsAt, timezone),
    endsAt: zonedLocalToUtc(parsed.data.endsAt, timezone),
    reason: parsed.data.reason,
  });
  revalidatePath(AVAILABILITY_PATH);
  return successState("Time off added.");
};

export const removeTimeOffAction = async (
  timeOffId: string,
): Promise<ActionState> => {
  const member = await requireClinicMember(EDITORS);
  if (!z.cuid().safeParse(timeOffId).success) return errorState("Not found.");

  const removed = await availability.removeTimeOff(member, timeOffId);
  revalidatePath(AVAILABILITY_PATH);
  return removed ? successState("Time off removed.") : errorState("Not found.");
};
