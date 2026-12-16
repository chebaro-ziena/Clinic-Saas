"use client";

import { useLocalizedActionState } from "@/lib/i18n/client";
import type { Messages } from "@/lib/i18n/messages/en";
import { Field, fieldAria } from "@/components/forms/field";
import { SubmitButton } from "@/components/forms/submit-button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  fieldError,
  idleState,
  valueOr,
  type ActionState,
} from "@/lib/actions/action-state";

type BookingFormProps = {
  action: (previous: ActionState, formData: FormData) => Promise<ActionState>;
  serviceId: string;
  doctorId: string;
  startsAt: string;
  /** Generated once per page render, so a double submit books only once. */
  idempotencyKey: string;
  labels: Messages["booking"]["form"];
};

export const BookingForm = ({
  action,
  serviceId,
  doctorId,
  startsAt,
  idempotencyKey,
  labels,
}: BookingFormProps) => {
  const [state, formAction] = useLocalizedActionState(action, idleState);
  const errorFor = (field: string) => fieldError(state, field);

  return (
    <form action={formAction} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="serviceId" value={serviceId} />
      <input type="hidden" name="doctorId" value={doctorId} />
      <input type="hidden" name="startsAt" value={startsAt} />
      <input type="hidden" name="idempotencyKey" value={idempotencyKey} />

      {state.status === "error" && (
        <p
          role="alert"
          className="bg-destructive/10 text-destructive rounded-md px-3 py-2 text-sm"
        >
          {state.message}
        </p>
      )}

      <Field id="booking-name" label={labels.name} error={errorFor("name")}>
        <Input
          {...fieldAria("booking-name", errorFor("name"))}
          name="name"
          autoComplete="name"
          required
          defaultValue={valueOr(state, "name", "")}
        />
      </Field>
      <Field id="booking-email" label={labels.email} error={errorFor("email")}>
        <Input
          {...fieldAria("booking-email", errorFor("email"))}
          name="email"
          type="email"
          autoComplete="email"
          required
          defaultValue={valueOr(state, "email", "")}
        />
      </Field>
      <Field id="booking-phone" label={labels.phone} error={errorFor("phone")}>
        <Input
          {...fieldAria("booking-phone", errorFor("phone"))}
          name="phone"
          type="tel"
          autoComplete="tel"
          defaultValue={valueOr(state, "phone", "")}
        />
      </Field>
      <Field id="booking-notes" label={labels.notes} error={errorFor("notes")}>
        <Textarea
          {...fieldAria("booking-notes", errorFor("notes"))}
          name="notes"
          rows={3}
          defaultValue={valueOr(state, "notes", "")}
        />
      </Field>
      <SubmitButton pendingLabel={labels.pending}>{labels.submit}</SubmitButton>
    </form>
  );
};
