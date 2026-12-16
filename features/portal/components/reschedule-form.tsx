"use client";

import { useActionState, useState } from "react";
import { SubmitButton } from "@/components/forms/submit-button";
import { idleState } from "@/lib/actions/action-state";
import { rescheduleAppointmentAction } from "../actions";

type RescheduleFormProps = {
  appointmentId: string;
  startsAt: string;
  labels: { submit: string; pending: string };
};

export const RescheduleForm = ({
  appointmentId,
  startsAt,
  labels,
}: RescheduleFormProps) => {
  const [state, formAction] = useActionState(
    rescheduleAppointmentAction,
    idleState,
  );
  // One key per chosen time: a double click moves the appointment once.
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  return (
    <form action={formAction} className="flex flex-col gap-2">
      <input type="hidden" name="appointmentId" value={appointmentId} />
      <input type="hidden" name="startsAt" value={startsAt} />
      <input type="hidden" name="idempotencyKey" value={idempotencyKey} />
      <SubmitButton pendingLabel={labels.pending}>{labels.submit}</SubmitButton>
      {state.status === "error" && (
        <p role="alert" className="text-destructive text-sm">
          {state.message}
        </p>
      )}
    </form>
  );
};
