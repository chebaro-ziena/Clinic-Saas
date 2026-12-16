"use client";

import { useNotify } from "@/hooks/use-action-toast";
import { useMessages } from "@/lib/i18n/client";
import { PencilIcon, Trash2Icon } from "lucide-react";
import { useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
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

export const ServiceActiveSwitch = ({
  serviceId,
  service,
}: ServiceRowActionsProps) => {
  const [pending, startTransition] = useTransition();
  const notify = useNotify();
  const { t } = useMessages();
  return (
    <Switch
      aria-label={t.dash.services.bookableLabel(service.name)}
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
  const notify = useNotify();
  const { t } = useMessages();
  const sv = t.dash.services;

  const handleDelete = () => {
    if (!window.confirm(sv.deleteConfirm(service.name))) return;
    startTransition(async () => notify(await deleteServiceAction(serviceId)));
  };

  return (
    <div className="flex justify-end gap-1">
      <ServiceDialog
        title={sv.editTitle}
        description={sv.editDescription}
        trigger={
          <Button
            variant="ghost"
            size="icon"
            aria-label={t.dash.common.edit(service.name)}
          >
            <PencilIcon />
          </Button>
        }
        action={updateServiceAction.bind(null, serviceId)}
        initial={service}
        submitLabel={t.dash.common.save}
      />
      <Button
        variant="ghost"
        size="icon"
        aria-label={t.dash.common.delete(service.name)}
        disabled={pending}
        onClick={handleDelete}
      >
        <Trash2Icon />
      </Button>
    </div>
  );
};
