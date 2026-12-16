"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cancelAppointmentAction } from "../actions";

type CancelAppointmentButtonProps = {
  appointmentId: string;
  status: string;
  label: string;
};

export const CancelAppointmentButton = ({
  appointmentId,
  status,
  label,
}: CancelAppointmentButtonProps) => {
  const [pending, startTransition] = useTransition();
  const cancel = () => {
    if (!window.confirm(`Cancel ${label}? This can't be undone.`)) return;
    startTransition(async () => {
      const result = await cancelAppointmentAction(appointmentId, status);
      if (result.status === "success") toast.success(result.message);
      if (result.status === "error") toast.error(result.message);
    });
  };
  return (
    <Button variant="outline" size="sm" disabled={pending} onClick={cancel}>
      {pending ? "Cancelling…" : "Cancel"}
    </Button>
  );
};
