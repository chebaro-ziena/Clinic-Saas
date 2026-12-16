"use client";

import { useLocalizedActionState, useMessages } from "@/lib/i18n/client";
import { useEffect, useRef } from "react";
import { Field, fieldAria } from "@/components/forms/field";
import { SubmitButton } from "@/components/forms/submit-button";
import { Input } from "@/components/ui/input";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { useActionToast } from "@/hooks/use-action-toast";
import { fieldError, idleState, valueOr } from "@/lib/actions/action-state";
import { ASSIGNABLE_ROLES } from "@/lib/auth/permissions";
import { inviteMemberAction } from "../actions";

export const InviteForm = () => {
  const [state, formAction] = useLocalizedActionState(
    inviteMemberAction,
    idleState,
  );
  const { t } = useMessages();
  const tm = t.dash.team;
  const formRef = useRef<HTMLFormElement>(null);
  useActionToast(state);
  useEffect(() => {
    if (state.status === "success") formRef.current?.reset();
  }, [state]);
  const errorFor = (field: string) => fieldError(state, field);

  return (
    <form
      ref={formRef}
      action={formAction}
      className="grid gap-4 sm:grid-cols-[1fr_auto_auto] sm:items-start"
    >
      <Field
        id="invite-email"
        label={t.dash.common.email}
        error={errorFor("email")}
      >
        <Input
          {...fieldAria("invite-email", errorFor("email"))}
          name="email"
          type="email"
          required
          placeholder={tm.emailPlaceholder}
          defaultValue={valueOr(state, "email", "")}
        />
      </Field>
      <Field
        id="invite-role"
        label={t.dash.common.role}
        error={errorFor("role")}
      >
        <NativeSelect
          {...fieldAria("invite-role", errorFor("role"))}
          name="role"
          defaultValue={valueOr(state, "role", "STAFF")}
        >
          {ASSIGNABLE_ROLES.map((role) => (
            <NativeSelectOption key={role} value={role}>
              {t.dash.roles[role]}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </Field>
      <SubmitButton pendingLabel={tm.sending} className="sm:mt-6">
        {tm.send}
      </SubmitButton>
      <ul className="text-muted-foreground text-sm sm:col-span-3">
        {ASSIGNABLE_ROLES.map((role) => (
          <li key={role}>
            <span className="text-foreground font-medium">
              {t.dash.roles[role]}:
            </span>{" "}
            {t.dash.roleDescriptions[role]}
          </li>
        ))}
      </ul>
    </form>
  );
};
