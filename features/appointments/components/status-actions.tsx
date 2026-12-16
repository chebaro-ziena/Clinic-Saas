"use client";

import { useNotify } from "@/hooks/use-action-toast";
import { useMessages } from "@/lib/i18n/client";
import { useTransition } from "react";
import { Button } from "@/components/ui/button";
import type { AppointmentStatus } from "@/lib/generated/prisma/enums";
import { setAppointmentStatusAction } from "../actions";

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
  const notify = useNotify();
  const { t } = useMessages();
  const labels: Partial<Record<AppointmentStatus, string>> =
    t.dash.appointments.actions;
  if (options.length === 0) return null;

  const change = (status: AppointmentStatus) => {
    if (
      status === "CANCELLED" &&
      !window.confirm(t.dash.appointments.cancelConfirm(patientName))
    ) {
      return;
    }
    startTransition(async () => {
      notify(await setAppointmentStatusAction(appointmentId, current, status));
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
          aria-label={`${labels[status] ?? status}: ${patientName}`}
          onClick={() => change(status)}
        >
          {labels[status] ?? status}
        </Button>
      ))}
    </div>
  );
};
