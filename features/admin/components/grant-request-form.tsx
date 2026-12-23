"use client";

import { useActionState } from "react";
import { Field, fieldAria } from "@/components/forms/field";
import { SubmitButton } from "@/components/forms/submit-button";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { useActionToast } from "@/hooks/use-action-toast";
import { fieldError, idleState, valueOr } from "@/lib/actions/action-state";
import { openAccessGrantAction } from "../actions";
import { GRANT_MINUTES } from "../schemas";

/** Break-glass request: a reason and a short duration, then the data opens. */
export const GrantRequestForm = ({ clinicId }: { clinicId: string }) => {
  const [state, formAction] = useActionState(openAccessGrantAction, idleState);
  useActionToast(state);
  const errorFor = (field: string) => fieldError(state, field);

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <input type="hidden" name="clinicId" value={clinicId} />
      <Field
        id="grant-reason"
        label="Reason"
        hint="Stored with every read and shown to the clinic in its audit log."
        error={errorFor("reason")}
      >
        <Textarea
          {...fieldAria("grant-reason", errorFor("reason"))}
          name="reason"
          required
          minLength={10}
          maxLength={500}
          placeholder="Support ticket #123: the owner reports a missing appointment"
          defaultValue={valueOr(state, "reason", "")}
        />
      </Field>
      <Field id="grant-minutes" label="Duration" error={errorFor("minutes")}>
        <NativeSelect
          {...fieldAria("grant-minutes", errorFor("minutes"))}
          name="minutes"
          defaultValue={valueOr(state, "minutes", "30")}
        >
          {GRANT_MINUTES.map((minutes) => (
            <NativeSelectOption key={minutes} value={minutes}>
              {minutes} minutes
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </Field>
      <SubmitButton pendingLabel="Opening…" className="self-start">
        Open access
      </SubmitButton>
    </form>
  );
};
