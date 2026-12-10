"use client";

import { useActionState } from "react";
import { Field, fieldAria } from "@/components/forms/field";
import { SubmitButton } from "@/components/forms/submit-button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useActionToast } from "@/hooks/use-action-toast";
import { fieldError, idleState, valueOr } from "@/lib/actions/action-state";
import { updateClinicSettingsAction } from "../actions";
import { TimezoneSelect } from "./timezone-select";

export type ClinicSettingsValues = {
  name: string;
  slug: string;
  timezone: string;
  phone: string | null;
  address: string | null;
  description?: string;
  website?: string;
  languages?: string[];
};

type ClinicSettingsFormProps = {
  clinic: ClinicSettingsValues;
  appUrl: string;
};

export const ClinicSettingsForm = ({
  clinic,
  appUrl,
}: ClinicSettingsFormProps) => {
  const [state, formAction] = useActionState(
    updateClinicSettingsAction,
    idleState,
  );
  useActionToast(state);
  const errorFor = (field: string) => fieldError(state, field);

  return (
    <form action={formAction} className="flex flex-col gap-5">
      <Field id="name" label="Clinic name" error={errorFor("name")}>
        <Input
          {...fieldAria("name", errorFor("name"))}
          name="name"
          required
          defaultValue={valueOr(state, "name", clinic.name)}
        />
      </Field>
      <Field
        id="slug"
        label="Booking page address"
        error={errorFor("slug")}
        hint={`${appUrl}/c/${clinic.slug}. Changing it breaks links you already shared.`}
      >
        <Input
          {...fieldAria("slug", errorFor("slug"))}
          name="slug"
          required
          defaultValue={valueOr(state, "slug", clinic.slug)}
        />
      </Field>
      <Field id="timezone" label="Timezone" error={errorFor("timezone")}>
        <TimezoneSelect
          {...fieldAria("timezone", errorFor("timezone"))}
          name="timezone"
          defaultValue={valueOr(state, "timezone", clinic.timezone)}
        />
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="phone" label="Phone" error={errorFor("phone")}>
          <Input
            {...fieldAria("phone", errorFor("phone"))}
            name="phone"
            type="tel"
            defaultValue={valueOr(state, "phone", clinic.phone)}
          />
        </Field>
        <Field id="address" label="Address" error={errorFor("address")}>
          <Input
            {...fieldAria("address", errorFor("address"))}
            name="address"
            defaultValue={valueOr(state, "address", clinic.address)}
          />
        </Field>
      </div>
      <Field
        id="description"
        label="About the clinic"
        error={errorFor("description")}
      >
        <Textarea
          {...fieldAria("description", errorFor("description"))}
          name="description"
          rows={4}
          defaultValue={valueOr(state, "description", clinic.description)}
        />
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="website" label="Website" error={errorFor("website")}>
          <Input
            {...fieldAria("website", errorFor("website"))}
            name="website"
            type="url"
            placeholder="https://"
            defaultValue={valueOr(state, "website", clinic.website)}
          />
        </Field>
        <Field
          id="languages"
          label="Languages spoken"
          error={errorFor("languages")}
          hint="Comma separated, e.g. ar, en, fr"
        >
          <Input
            {...fieldAria("languages", errorFor("languages"))}
            name="languages"
            defaultValue={valueOr(
              state,
              "languages",
              clinic.languages?.join(", "),
            )}
          />
        </Field>
      </div>
      <div>
        <SubmitButton pendingLabel="Saving…">Save changes</SubmitButton>
      </div>
    </form>
  );
};
