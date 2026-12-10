"use client";

import { Trash2Icon } from "lucide-react";
import { useTransition } from "react";
import { toast } from "sonner";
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
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={`Remove time off ${label}`}
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const result = await removeTimeOffAction(timeOffId);
          if (result.status === "success") toast.success(result.message);
          if (result.status === "error") toast.error(result.message);
        })
      }
    >
      <Trash2Icon />
    </Button>
  );
};
