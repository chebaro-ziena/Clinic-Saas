"use client";

import { useActionState } from "react";
import { SubmitButton } from "@/components/forms/submit-button";
import { idleState } from "@/lib/actions/action-state";
import { acceptInvitationAction } from "../actions";

export const AcceptInviteButton = ({ token }: { token: string }) => {
  const [state, formAction] = useActionState(
    () => acceptInvitationAction(token),
    idleState,
  );
  return (
    <form action={formAction} className="flex flex-col gap-2">
      <SubmitButton pendingLabel="Joining…">Accept invitation</SubmitButton>
      {state.status === "error" && (
        <p role="alert" className="text-destructive text-sm">
          {state.message}
        </p>
      )}
    </form>
  );
};
