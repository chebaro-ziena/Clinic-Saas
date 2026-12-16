"use client";

import { useNotify } from "@/hooks/use-action-toast";
import { useMessages } from "@/lib/i18n/client";
import { useTransition } from "react";
import { Button } from "@/components/ui/button";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { MembershipRole } from "@/lib/generated/prisma/enums";
import {
  changeMemberRoleAction,
  removeMemberAction,
  resendInvitationAction,
  revokeInvitationAction,
} from "../actions";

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
  const notify = useNotify();
  const { t } = useMessages();
  const tm = t.dash.team;

  const changeRole = (next: string) =>
    startTransition(async () =>
      notify(await changeMemberRoleAction(membershipId, next)),
    );

  const remove = () => {
    const question = isSelf ? tm.leaveConfirm : tm.removeConfirm(name);
    if (!window.confirm(question)) return;
    startTransition(async () => notify(await removeMemberAction(membershipId)));
  };

  return (
    <div className="flex items-center justify-end gap-2">
      <NativeSelect
        aria-label={tm.roleFor(name)}
        value={role}
        disabled={pending}
        onChange={(event) => changeRole(event.target.value)}
        size="sm"
      >
        {ROLES.map((option) => (
          <NativeSelectOption key={option} value={option}>
            {t.dash.roles[option]}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      <Button
        variant="ghost"
        size="sm"
        disabled={pending}
        onClick={remove}
        aria-label={isSelf ? tm.leaveClinic : t.dash.common.remove(name)}
      >
        {isSelf ? tm.leave : tm.remove}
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
  const notify = useNotify();
  const { t } = useMessages();
  const tm = t.dash.team;
  return (
    <div className="flex justify-end gap-1">
      <Button
        variant="outline"
        size="sm"
        disabled={pending}
        aria-label={tm.resendTo(email)}
        onClick={() =>
          startTransition(async () =>
            notify(await resendInvitationAction(invitationId)),
          )
        }
      >
        {tm.resend}
      </Button>
      <Button
        variant="ghost"
        size="sm"
        disabled={pending}
        aria-label={tm.revokeTo(email)}
        onClick={() =>
          startTransition(async () =>
            notify(await revokeInvitationAction(invitationId)),
          )
        }
      >
        {tm.revoke}
      </Button>
    </div>
  );
};
