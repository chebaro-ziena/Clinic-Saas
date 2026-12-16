"use client";

import { useNotify } from "@/hooks/use-action-toast";
import { useMessages } from "@/lib/i18n/client";
import { PencilIcon, Trash2Icon } from "lucide-react";
import { useTransition } from "react";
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
  const notify = useNotify();
  const { t } = useMessages();
  const d = t.dash.doctors;

  const handleRemove = () => {
    if (!window.confirm(d.removeConfirm(doctor.name))) {
      return;
    }
    startTransition(async () => {
      notify(await removeDoctorAction(doctorId));
    });
  };

  return (
    <div className="flex justify-end gap-1">
      <DoctorDialog
        title={d.editTitle}
        description={d.editDescription}
        trigger={
          <Button
            variant="ghost"
            size="icon"
            aria-label={t.dash.common.edit(doctor.name)}
          >
            <PencilIcon />
          </Button>
        }
        action={updateDoctorAction.bind(null, doctorId)}
        initial={doctor}
        submitLabel={t.dash.common.save}
      />
      <Button
        variant="ghost"
        size="icon"
        aria-label={t.dash.common.remove(doctor.name)}
        disabled={pending}
        onClick={handleRemove}
      >
        <Trash2Icon />
      </Button>
    </div>
  );
};
