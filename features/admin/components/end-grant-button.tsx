"use client";

import { useActionState } from "react";
import { SubmitButton } from "@/components/forms/submit-button";
import { useActionToast } from "@/hooks/use-action-toast";
import { idleState } from "@/lib/actions/action-state";
import { revokeAccessGrantAction } from "../actions";

export const EndGrantButton = ({
  clinicId,
  grantId,
}: {
  clinicId: string;
  grantId: string;
}) => {
  const [state, formAction] = useActionState(
    revokeAccessGrantAction,
    idleState,
  );
  useActionToast(state);

  return (
    <form action={formAction}>
      <input type="hidden" name="clinicId" value={clinicId} />
      <input type="hidden" name="grantId" value={grantId} />
      <SubmitButton variant="outline" size="sm" pendingLabel="Ending…">
        End access now
      </SubmitButton>
    </form>
  );
};
