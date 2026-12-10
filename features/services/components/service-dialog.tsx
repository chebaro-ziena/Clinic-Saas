"use client";

import { useCallback, useState, type ReactElement } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import type { ActionState } from "@/lib/actions/action-state";
import { ServiceForm, type ServiceFormValues } from "./service-form";

type ServiceDialogProps = {
  title: string;
  description: string;
  trigger: ReactElement;
  action: (previous: ActionState, formData: FormData) => Promise<ActionState>;
  initial?: ServiceFormValues;
  submitLabel: string;
};

export const ServiceDialog = ({
  title,
  description,
  trigger,
  action,
  initial,
  submitLabel,
}: ServiceDialogProps) => {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={trigger} />
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <ServiceForm
          action={action}
          initial={initial}
          submitLabel={submitLabel}
          onSuccess={close}
        />
      </DialogContent>
    </Dialog>
  );
};
