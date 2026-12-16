"use client";

import { useLocalizedActionState, useMessages } from "@/lib/i18n/client";
import { useEffect, useRef } from "react";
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
  const [state, formAction] = useLocalizedActionState(
    addTimeOffAction,
    idleState,
  );
  const { t } = useMessages();
  const a = t.dash.availability;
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
        <Field id="timeoff-start" label={a.from} error={errorFor("startsAt")}>
          <Input
            {...fieldAria("timeoff-start", errorFor("startsAt"))}
            name="startsAt"
            type="datetime-local"
            required
            defaultValue={valueOr(state, "startsAt", "")}
          />
        </Field>
        <Field id="timeoff-end" label={a.until} error={errorFor("endsAt")}>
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
        label={a.reason}
        error={errorFor("reason")}
        hint={a.reasonHint(timezone)}
      >
        <Input
          {...fieldAria("timeoff-reason", errorFor("reason"))}
          name="reason"
          defaultValue={valueOr(state, "reason", "")}
        />
      </Field>
      <div>
        <SubmitButton variant="outline" pendingLabel={a.adding}>
          {a.addTimeOff}
        </SubmitButton>
      </div>
    </form>
  );
};
