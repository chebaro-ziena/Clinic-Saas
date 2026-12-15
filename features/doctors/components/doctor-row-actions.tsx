"use client";

import { PencilIcon, Trash2Icon } from "lucide-react";
import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { removeDoctorAction, updateDoctorAction } from "../actions";
import { DoctorDialog, type DoctorFormValues } from "./doctor-dialog";

type DoctorRowActionsProps = {
  doctorId: string;
  doctor: DoctorFormValues;
};

export const DoctorRowActions = ({
  doctorId,
  doctor,
}: DoctorRowActionsProps) => {
  const [pending, startTransition] = useTransition();

  const handleRemove = () => {
    if (
      !window.confirm(
        `Remove ${doctor.name}? Patients can no longer book them. Past appointments are kept.`,
      )
    ) {
      return;
    }
    startTransition(async () => {
      const state = await removeDoctorAction(doctorId);
      if (state.status === "success") toast.success(state.message);
      if (state.status === "error") toast.error(state.message);
    });
  };

  return (
    <div className="flex justify-end gap-1">
      <DoctorDialog
        title="Edit doctor"
        description="Shown to patients on your booking page."
        trigger={
          <Button
            variant="ghost"
            size="icon"
            aria-label={`Edit ${doctor.name}`}
          >
            <PencilIcon />
          </Button>
        }
        action={updateDoctorAction.bind(null, doctorId)}
        initial={doctor}
        submitLabel="Save changes"
      />
      <Button
        variant="ghost"
        size="icon"
        aria-label={`Remove ${doctor.name}`}
        disabled={pending}
        onClick={handleRemove}
      >
        <Trash2Icon />
      </Button>
    </div>
  );
};
