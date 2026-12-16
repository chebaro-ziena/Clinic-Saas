"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cancelAppointmentAction } from "../actions";

type CancelAppointmentButtonProps = {
  appointmentId: string;
  status: string;
  labels: { cancel: string; cancelling: string; confirm: string };
};

export const CancelAppointmentButton = ({
  appointmentId,
  status,
  labels,
}: CancelAppointmentButtonProps) => {
  const [pending, startTransition] = useTransition();
  const cancel = () => {
    if (!window.confirm(labels.confirm)) return;
    startTransition(async () => {
      const result = await cancelAppointmentAction(appointmentId, status);
      if (result.status === "success") toast.success(result.message);
      if (result.status === "error") toast.error(result.message);
    });
  };
  return (
    <Button variant="outline" size="sm" disabled={pending} onClick={cancel}>
      {pending ? labels.cancelling : labels.cancel}
    </Button>
  );
};
