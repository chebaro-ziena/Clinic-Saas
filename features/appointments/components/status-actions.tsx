"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { AppointmentStatus } from "@/lib/generated/prisma/enums";
import { setAppointmentStatusAction } from "../actions";

const ACTION_LABELS: Partial<Record<AppointmentStatus, string>> = {
  CONFIRMED: "Confirm",
  COMPLETED: "Completed",
  NO_SHOW: "No-show",
  CANCELLED: "Cancel",
};

type StatusActionsProps = {
  appointmentId: string;
  patientName: string;
  /** The status shown to the user, sent back for the concurrency check. */
  current: AppointmentStatus;
  /** Allowed next statuses, computed on the server. */
  options: readonly AppointmentStatus[];
};

export const StatusActions = ({
  appointmentId,
  patientName,
  current,
  options,
}: StatusActionsProps) => {
  const [pending, startTransition] = useTransition();
  if (options.length === 0) return null;

  const change = (status: AppointmentStatus) => {
    if (
      status === "CANCELLED" &&
      !window.confirm(
        `Cancel ${patientName}'s appointment? The time becomes bookable again. This can't be undone.`,
      )
    ) {
      return;
    }
    startTransition(async () => {
      const state = await setAppointmentStatusAction(
        appointmentId,
        current,
        status,
      );
      if (state.status === "success") toast.success(state.message);
      if (state.status === "error") toast.error(state.message);
    });
  };

  return (
    <div className="flex flex-wrap justify-end gap-1">
      {options.map((status) => (
        <Button
          key={status}
          size="sm"
          variant={status === "CANCELLED" ? "ghost" : "outline"}
          disabled={pending}
          aria-label={`${ACTION_LABELS[status] ?? status}: ${patientName}`}
          onClick={() => change(status)}
        >
          {ACTION_LABELS[status] ?? status}
        </Button>
      ))}
    </div>
  );
};
