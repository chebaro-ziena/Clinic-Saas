"use client";

import { useLocalizedActionState, useMessages } from "@/lib/i18n/client";
import { useState } from "react";
import { Field, fieldAria } from "@/components/forms/field";
import { SubmitButton } from "@/components/forms/submit-button";
import { Input } from "@/components/ui/input";
import { useActionToast } from "@/hooks/use-action-toast";
import { fieldError, idleState, valueOr } from "@/lib/actions/action-state";
import { createClinicAction } from "../actions";
import { suggestSlug } from "../schemas";
import { TimezoneSelect } from "./timezone-select";

type OnboardingFormProps = {
  defaultDoctorName: string;
  appUrl: string;
};

export const OnboardingForm = ({
  defaultDoctorName,
  appUrl,
}: OnboardingFormProps) => {
  const [state, formAction] = useLocalizedActionState(
    createClinicAction,
    idleState,
  );
  const { t } = useMessages();
  const o = t.dash.onboarding;
  const [slug, setSlug] = useState(valueOr(state, "slug", ""));
  const [slugEdited, setSlugEdited] = useState(false);
  useActionToast(state);

  const errorFor = (field: string) => fieldError(state, field);

  return (
    <form action={formAction} className="flex flex-col gap-5">
      <Field
        id="clinicName"
        label={o.clinicName}
        error={errorFor("clinicName")}
      >
        <Input
          {...fieldAria("clinicName", errorFor("clinicName"))}
          name="clinicName"
          required
          defaultValue={valueOr(state, "clinicName", "")}
          onChange={(event) => {
            if (!slugEdited) setSlug(suggestSlug(event.target.value));
          }}
        />
      </Field>

      <Field
        id="slug"
        label={o.slug}
        error={errorFor("slug")}
        hint={`${appUrl}/c/${slug || "your-clinic"}`}
      >
        <Input
          {...fieldAria("slug", errorFor("slug"))}
          name="slug"
          required
          value={slug}
          onChange={(event) => {
            setSlugEdited(true);
            setSlug(event.target.value.toLowerCase());
          }}
        />
      </Field>

      <Field id="timezone" label={o.timezone} error={errorFor("timezone")}>
        <TimezoneSelect
          {...fieldAria("timezone", errorFor("timezone"))}
          name="timezone"
          defaultValue={valueOr(state, "timezone", "")}
        />
      </Field>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="phone" label={o.phoneOptional} error={errorFor("phone")}>
          <Input
            {...fieldAria("phone", errorFor("phone"))}
            name="phone"
            type="tel"
            defaultValue={valueOr(state, "phone", "")}
          />
        </Field>
        <Field
          id="address"
          label={o.addressOptional}
          error={errorFor("address")}
        >
          <Input
            {...fieldAria("address", errorFor("address"))}
            name="address"
            defaultValue={valueOr(state, "address", "")}
          />
        </Field>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field
          id="doctorName"
          label={o.doctorName}
          error={errorFor("doctorName")}
        >
          <Input
            {...fieldAria("doctorName", errorFor("doctorName"))}
            name="doctorName"
            required
            defaultValue={valueOr(state, "doctorName", defaultDoctorName)}
          />
        </Field>
        <Field
          id="specialty"
          label={o.specialtyOptional}
          error={errorFor("specialty")}
        >
          <Input
            {...fieldAria("specialty", errorFor("specialty"))}
            name="specialty"
            defaultValue={valueOr(state, "specialty", "")}
          />
        </Field>
      </div>

      <SubmitButton pendingLabel={o.pending}>{o.submit}</SubmitButton>
    </form>
  );
};
