"use client";

import { useActionState, useEffect, useRef } from "react";
import { Field, fieldAria } from "@/components/forms/field";
import { SubmitButton } from "@/components/forms/submit-button";
import { Input } from "@/components/ui/input";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { useActionToast } from "@/hooks/use-action-toast";
import { fieldError, idleState, valueOr } from "@/lib/actions/action-state";
import {
  ASSIGNABLE_ROLES,
  ROLE_DESCRIPTIONS,
  ROLE_LABELS,
} from "@/lib/auth/permissions";
import { inviteMemberAction } from "../actions";

export const InviteForm = () => {
  const [state, formAction] = useActionState(inviteMemberAction, idleState);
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
      <Field id="invite-email" label="Email" error={errorFor("email")}>
        <Input
          {...fieldAria("invite-email", errorFor("email"))}
          name="email"
          type="email"
          required
          placeholder="colleague@example.com"
          defaultValue={valueOr(state, "email", "")}
        />
      </Field>
      <Field id="invite-role" label="Role" error={errorFor("role")}>
        <NativeSelect
          {...fieldAria("invite-role", errorFor("role"))}
          name="role"
          defaultValue={valueOr(state, "role", "STAFF")}
        >
          {ASSIGNABLE_ROLES.map((role) => (
            <NativeSelectOption key={role} value={role}>
              {ROLE_LABELS[role]}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </Field>
      <SubmitButton pendingLabel="Sending…" className="sm:mt-6">
        Send invite
      </SubmitButton>
      <ul className="text-muted-foreground text-sm sm:col-span-3">
        {ASSIGNABLE_ROLES.map((role) => (
          <li key={role}>
            <span className="text-foreground font-medium">
              {ROLE_LABELS[role]}:
            </span>{" "}
            {ROLE_DESCRIPTIONS[role]}
          </li>
        ))}
      </ul>
    </form>
  );
};
