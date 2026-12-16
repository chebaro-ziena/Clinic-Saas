"use client";

import { useNotify } from "@/hooks/use-action-toast";
import { useMessages } from "@/lib/i18n/client";
import { Trash2Icon } from "lucide-react";
import { useTransition } from "react";
import { Button } from "@/components/ui/button";
import { removeTimeOffAction } from "../actions";

export const RemoveTimeOffButton = ({
  timeOffId,
  label,
}: {
  timeOffId: string;
  label: string;
}) => {
  const [pending, startTransition] = useTransition();
  const notify = useNotify();
  const { t } = useMessages();
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={t.dash.availability.removeTimeOff(label)}
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          notify(await removeTimeOffAction(timeOffId));
        })
      }
    >
      <Trash2Icon />
    </Button>
  );
};
