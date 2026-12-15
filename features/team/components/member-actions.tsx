"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import type { ActionState } from "@/lib/actions/action-state";
import { ROLE_LABELS } from "@/lib/auth/permissions";
import { MembershipRole } from "@/lib/generated/prisma/enums";
import {
  changeMemberRoleAction,
  removeMemberAction,
  resendInvitationAction,
  revokeInvitationAction,
} from "../actions";

const notify = (state: ActionState) => {
  if (state.status === "success") toast.success(state.message);
  if (state.status === "error") toast.error(state.message);
};

const ROLES = Object.values(MembershipRole);

type MemberActionsProps = {
  membershipId: string;
  name: string;
  role: MembershipRole;
  isSelf: boolean;
};

export const MemberActions = ({
  membershipId,
  name,
  role,
  isSelf,
}: MemberActionsProps) => {
  const [pending, startTransition] = useTransition();

  const changeRole = (next: string) =>
    startTransition(async () =>
      notify(await changeMemberRoleAction(membershipId, next)),
    );

  const remove = () => {
    const question = isSelf
      ? "Leave this clinic? You lose access right away."
      : `Remove ${name} from the team? They lose access right away. Their appointments are kept.`;
    if (!window.confirm(question)) return;
    startTransition(async () => notify(await removeMemberAction(membershipId)));
  };

  return (
    <div className="flex items-center justify-end gap-2">
      <NativeSelect
        aria-label={`Role for ${name}`}
        value={role}
        disabled={pending}
        onChange={(event) => changeRole(event.target.value)}
        size="sm"
      >
        {ROLES.map((option) => (
          <NativeSelectOption key={option} value={option}>
            {ROLE_LABELS[option]}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      <Button
        variant="ghost"
        size="sm"
        disabled={pending}
        onClick={remove}
        aria-label={isSelf ? "Leave clinic" : `Remove ${name}`}
      >
        {isSelf ? "Leave" : "Remove"}
      </Button>
    </div>
  );
};

type InvitationActionsProps = { invitationId: string; email: string };

export const InvitationActions = ({
  invitationId,
  email,
}: InvitationActionsProps) => {
  const [pending, startTransition] = useTransition();
  return (
    <div className="flex justify-end gap-1">
      <Button
        variant="outline"
        size="sm"
        disabled={pending}
        aria-label={`Resend invite to ${email}`}
        onClick={() =>
          startTransition(async () =>
            notify(await resendInvitationAction(invitationId)),
          )
        }
      >
        Resend
      </Button>
      <Button
        variant="ghost"
        size="sm"
        disabled={pending}
        aria-label={`Revoke invite to ${email}`}
        onClick={() =>
          startTransition(async () =>
            notify(await revokeInvitationAction(invitationId)),
          )
        }
      >
        Revoke
      </Button>
    </div>
  );
};
