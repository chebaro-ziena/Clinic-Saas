"use client";

import { useLocalizedActionState, useMessages } from "@/lib/i18n/client";
import { SubmitButton } from "@/components/forms/submit-button";
import { idleState } from "@/lib/actions/action-state";
import { acceptInvitationAction } from "../actions";

export const AcceptInviteButton = ({ token }: { token: string }) => {
  const { t } = useMessages();
  const [state, formAction] = useLocalizedActionState(
    () => acceptInvitationAction(token),
    idleState,
  );
  return (
    <form action={formAction} className="flex flex-col gap-2">
      <SubmitButton pendingLabel={t.dash.invite.joining}>
        {t.dash.invite.accept}
      </SubmitButton>
      {state.status === "error" && (
        <p role="alert" className="text-destructive text-sm">
          {state.message}
        </p>
      )}
    </form>
  );
};
