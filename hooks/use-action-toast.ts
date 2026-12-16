"use client";

import { useMessages } from "@/lib/i18n/client";
import { translateMessage } from "@/lib/i18n/translate";
import { useEffect } from "react";
import { toast } from "sonner";
import type { ActionState } from "@/lib/actions/action-state";

/** Toasts an action result in the visitor's language (for direct action calls). */
export const useNotify = () => {
  const { locale } = useMessages();
  return (state: ActionState) => {
    if (state.status === "idle") return;
    const message = translateMessage(state.message, locale);
    if (state.status === "success") toast.success(message);
    if (state.status === "error") toast.error(message);
  };
};

/** Shows a toast whenever a form action returns a new success or error state. */
export const useActionToast = (state: ActionState) => {
  const { locale } = useMessages();
  useEffect(() => {
    if (state.status === "idle") return;
    const message = translateMessage(state.message, locale);
    if (state.status === "success") toast.success(message);
    if (state.status === "error") toast.error(message);
    // Toast once per new state; a language switch must not re-toast.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);
};
