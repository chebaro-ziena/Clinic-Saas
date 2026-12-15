"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { listDoctors } from "@/features/doctors/service";
import {
  errorState,
  successState,
  validationErrorState,
  type ActionState,
} from "@/lib/actions/action-state";
import { requireClinicMember, type ClinicMember } from "@/lib/auth/guards";
import { canManageSchedule } from "@/lib/auth/permissions";
import { zonedLocalToUtc } from "@/lib/scheduling/timezone";
import { timeOffSchema, weeklyScheduleSchema } from "./schemas";
import * as availability from "./service";

const AVAILABILITY_PATH = "/dashboard/availability";
const idSchema = z.cuid();
const forbidden = errorState("You can't change this doctor's schedule.");
const notFound = errorState("Not found.");

/**
 * Resolves the posted doctor and checks the member may edit their schedule:
 * owners and staff any doctor, doctors only themselves.
 */
const requireScheduleEditor = async (
  doctorId: unknown,
): Promise<
  | { ok: true; member: ClinicMember; doctorId: string }
  | { ok: false; state: ActionState }
> => {
  const member = await requireClinicMember();
  const parsed = idSchema.safeParse(doctorId);
  if (!parsed.success) return { ok: false, state: notFound };
  const doctors = await listDoctors(member.clinicId);
  if (!doctors.some((doctor) => doctor.id === parsed.data)) {
    return { ok: false, state: notFound };
  }
  if (!canManageSchedule(member, parsed.data)) {
    return { ok: false, state: forbidden };
  }
  return { ok: true, member, doctorId: parsed.data };
};

export const saveWeeklyScheduleAction = async (
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> => {
  const editor = await requireScheduleEditor(formData.get("doctorId"));
  if (!editor.ok) return editor.state;

  const parsed = weeklyScheduleSchema.safeParse(formData.get("schedule"));
  if (!parsed.success) {
    return errorState(parsed.error.issues[0]?.message ?? "Invalid schedule.");
  }

  await availability.replaceWeeklySchedule(
    editor.member,
    editor.doctorId,
    parsed.data,
  );
  revalidatePath(AVAILABILITY_PATH);
  return successState("Working hours saved.");
};

export const addTimeOffAction = async (
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> => {
  const editor = await requireScheduleEditor(formData.get("doctorId"));
  if (!editor.ok) return editor.state;

  const parsed = timeOffSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return validationErrorState(parsed.error, formData);

  const { timezone } = editor.member.clinic;
  await availability.addTimeOff(editor.member, editor.doctorId, {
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
  const member = await requireClinicMember();
  if (!idSchema.safeParse(timeOffId).success) return notFound;

  const doctorId = await availability.getTimeOffDoctorId(
    member.clinicId,
    timeOffId,
  );
  if (!doctorId) return notFound;
  if (!canManageSchedule(member, doctorId)) return forbidden;

  const removed = await availability.removeTimeOff(member, timeOffId);
  revalidatePath(AVAILABILITY_PATH);
  return removed ? successState("Time off removed.") : notFound;
};
