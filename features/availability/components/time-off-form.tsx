"use client";

import { useActionState, useEffect, useRef } from "react";
import { Field, fieldAria } from "@/components/forms/field";
import { SubmitButton } from "@/components/forms/submit-button";
import { Input } from "@/components/ui/input";
import { useActionToast } from "@/hooks/use-action-toast";
import { fieldError, idleState, valueOr } from "@/lib/actions/action-state";
import { addTimeOffAction } from "../actions";

export const TimeOffForm = ({
  timezone,
  doctorId,
}: {
  timezone: string;
  doctorId: string;
}) => {
  const [state, formAction] = useActionState(addTimeOffAction, idleState);
  const formRef = useRef<HTMLFormElement>(null);
  useActionToast(state);
  useEffect(() => {
    if (state.status === "success") formRef.current?.reset();
  }, [state]);

  const errorFor = (field: string) => fieldError(state, field);

  return (
    <form ref={formRef} action={formAction} className="flex flex-col gap-4">
      <input type="hidden" name="doctorId" value={doctorId} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="timeoff-start" label="From" error={errorFor("startsAt")}>
          <Input
            {...fieldAria("timeoff-start", errorFor("startsAt"))}
            name="startsAt"
            type="datetime-local"
            required
            defaultValue={valueOr(state, "startsAt", "")}
          />
        </Field>
        <Field id="timeoff-end" label="Until" error={errorFor("endsAt")}>
          <Input
            {...fieldAria("timeoff-end", errorFor("endsAt"))}
            name="endsAt"
            type="datetime-local"
            required
            defaultValue={valueOr(state, "endsAt", "")}
          />
        </Field>
      </div>
      <Field
        id="timeoff-reason"
        label="Reason (optional, not shown to patients)"
        error={errorFor("reason")}
        hint={`Times are in the clinic timezone (${timezone}).`}
      >
        <Input
          {...fieldAria("timeoff-reason", errorFor("reason"))}
          name="reason"
          defaultValue={valueOr(state, "reason", "")}
        />
      </Field>
      <div>
        <SubmitButton variant="outline" pendingLabel="Adding…">
          Add time off
        </SubmitButton>
      </div>
    </form>
  );
};
