"use client";

import { PencilIcon, Trash2Icon } from "lucide-react";
import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import type { ActionState } from "@/lib/actions/action-state";
import {
  deleteServiceAction,
  setServiceActiveAction,
  updateServiceAction,
} from "../actions";
import { ServiceDialog } from "./service-dialog";
import type { ServiceFormValues } from "./service-form";

type ServiceRowActionsProps = {
  serviceId: string;
  service: ServiceFormValues;
};

const notify = (state: ActionState) => {
  if (state.status === "success") toast.success(state.message);
  if (state.status === "error") toast.error(state.message);
};

export const ServiceActiveSwitch = ({
  serviceId,
  service,
}: ServiceRowActionsProps) => {
  const [pending, startTransition] = useTransition();
  return (
    <Switch
      aria-label={`${service.name} bookable`}
      checked={service.active}
      disabled={pending}
      onCheckedChange={(active) =>
        startTransition(async () =>
          notify(await setServiceActiveAction(serviceId, active)),
        )
      }
    />
  );
};

export const ServiceRowActions = ({
  serviceId,
  service,
}: ServiceRowActionsProps) => {
  const [pending, startTransition] = useTransition();

  const handleDelete = () => {
    if (
      !window.confirm(`Delete "${service.name}"? Past appointments are kept.`)
    )
      return;
    startTransition(async () => notify(await deleteServiceAction(serviceId)));
  };

  return (
    <div className="flex justify-end gap-1">
      <ServiceDialog
        title="Edit service"
        description="Changes apply to new bookings."
        trigger={
          <Button
            variant="ghost"
            size="icon"
            aria-label={`Edit ${service.name}`}
          >
            <PencilIcon />
          </Button>
        }
        action={updateServiceAction.bind(null, serviceId)}
        initial={service}
        submitLabel="Save changes"
      />
      <Button
        variant="ghost"
        size="icon"
        aria-label={`Delete ${service.name}`}
        disabled={pending}
        onClick={handleDelete}
      >
        <Trash2Icon />
      </Button>
    </div>
  );
};
