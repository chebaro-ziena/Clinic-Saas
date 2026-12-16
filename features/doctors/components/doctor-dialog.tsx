"use client";

import { useLocalizedActionState, useMessages } from "@/lib/i18n/client";
import { useCallback, useEffect, useState, type ReactElement } from "react";
import { Field, fieldAria } from "@/components/forms/field";
import { SubmitButton } from "@/components/forms/submit-button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useActionToast } from "@/hooks/use-action-toast";
import {
  fieldError,
  idleState,
  valueOr,
  type ActionState,
} from "@/lib/actions/action-state";

export type DoctorFormValues = {
  name: string;
  specialty: string | null;
  bio: string | null;
};

type DoctorDialogProps = {
  title: string;
  description: string;
  trigger: ReactElement;
  action: (previous: ActionState, formData: FormData) => Promise<ActionState>;
  initial?: DoctorFormValues;
  submitLabel: string;
};

const EMPTY: DoctorFormValues = { name: "", specialty: null, bio: null };

const DoctorForm = ({
  action,
  initial,
  submitLabel,
  onSuccess,
}: Pick<DoctorDialogProps, "action" | "submitLabel"> & {
  initial: DoctorFormValues;
  onSuccess: () => void;
}) => {
  const [state, formAction] = useLocalizedActionState(action, idleState);
  const { t } = useMessages();
  const d = t.dash.doctors;
  useActionToast(state);
  useEffect(() => {
    if (state.status === "success") onSuccess();
  }, [state, onSuccess]);
  const errorFor = (field: string) => fieldError(state, field);

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <Field
        id="doctor-name"
        label={t.dash.common.name}
        error={errorFor("name")}
      >
        <Input
          {...fieldAria("doctor-name", errorFor("name"))}
          name="name"
          required
          placeholder={d.namePlaceholder}
          defaultValue={valueOr(state, "name", initial.name)}
        />
      </Field>
      <Field
        id="doctor-specialty"
        label={d.specialtyOptional}
        error={errorFor("specialty")}
      >
        <Input
          {...fieldAria("doctor-specialty", errorFor("specialty"))}
          name="specialty"
          placeholder={d.specialtyPlaceholder}
          defaultValue={valueOr(state, "specialty", initial.specialty)}
        />
      </Field>
      <Field id="doctor-bio" label={d.bioOptional} error={errorFor("bio")}>
        <Textarea
          {...fieldAria("doctor-bio", errorFor("bio"))}
          name="bio"
          rows={3}
          defaultValue={valueOr(state, "bio", initial.bio)}
        />
      </Field>
      <SubmitButton pendingLabel={t.dash.common.saving}>
        {submitLabel}
      </SubmitButton>
    </form>
  );
};

export const DoctorDialog = ({
  title,
  description,
  trigger,
  action,
  initial = EMPTY,
  submitLabel,
}: DoctorDialogProps) => {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={trigger} />
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <DoctorForm
          action={action}
          initial={initial}
          submitLabel={submitLabel}
          onSuccess={close}
        />
      </DialogContent>
    </Dialog>
  );
};
