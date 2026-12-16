"use client";

import { useLocalizedActionState, useMessages } from "@/lib/i18n/client";
import { useEffect } from "react";
import { Field, fieldAria } from "@/components/forms/field";
import { SubmitButton } from "@/components/forms/submit-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useActionToast } from "@/hooks/use-action-toast";
import {
  fieldError,
  idleState,
  valueOr,
  type ActionState,
} from "@/lib/actions/action-state";
import { formatPrice } from "../schemas";

export type ServiceFormValues = {
  name: string;
  description: string | null;
  durationMinutes: number;
  priceCents: number;
  active: boolean;
};

type ServiceFormProps = {
  action: (previous: ActionState, formData: FormData) => Promise<ActionState>;
  initial?: ServiceFormValues;
  submitLabel: string;
  onSuccess?: () => void;
};

const NEW_SERVICE: ServiceFormValues = {
  name: "",
  description: null,
  durationMinutes: 30,
  priceCents: 0,
  active: true,
};

export const ServiceForm = ({
  action,
  initial = NEW_SERVICE,
  submitLabel,
  onSuccess,
}: ServiceFormProps) => {
  const [state, formAction] = useLocalizedActionState(action, idleState);
  const { t } = useMessages();
  const sv = t.dash.services;
  useActionToast(state);
  useEffect(() => {
    if (state.status === "success") onSuccess?.();
  }, [state, onSuccess]);

  const errorFor = (field: string) => fieldError(state, field);
  const activeDefault =
    state.status === "error" && state.values
      ? state.values.active === "on"
      : initial.active;

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <Field
        id="service-name"
        label={t.dash.common.name}
        error={errorFor("name")}
      >
        <Input
          {...fieldAria("service-name", errorFor("name"))}
          name="name"
          required
          defaultValue={valueOr(state, "name", initial.name)}
        />
      </Field>
      <Field
        id="service-description"
        label={sv.descriptionOptional}
        error={errorFor("description")}
      >
        <Textarea
          {...fieldAria("service-description", errorFor("description"))}
          name="description"
          rows={3}
          defaultValue={valueOr(state, "description", initial.description)}
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          id="service-duration"
          label={sv.durationMinutes}
          error={errorFor("durationMinutes")}
        >
          <Input
            {...fieldAria("service-duration", errorFor("durationMinutes"))}
            name="durationMinutes"
            type="number"
            min={5}
            max={480}
            step={5}
            required
            defaultValue={valueOr(
              state,
              "durationMinutes",
              initial.durationMinutes,
            )}
          />
        </Field>
        <Field id="service-price" label={sv.price} error={errorFor("price")}>
          <Input
            {...fieldAria("service-price", errorFor("price"))}
            name="price"
            inputMode="decimal"
            required
            defaultValue={valueOr(
              state,
              "price",
              formatPrice(initial.priceCents),
            )}
          />
        </Field>
      </div>
      <div className="flex items-center gap-2">
        <Switch
          id="service-active"
          name="active"
          value="on"
          defaultChecked={activeDefault}
        />
        <Label htmlFor="service-active">{sv.activeLabel}</Label>
      </div>
      <SubmitButton pendingLabel={t.dash.common.saving}>
        {submitLabel}
      </SubmitButton>
    </form>
  );
};
