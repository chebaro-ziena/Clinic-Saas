"use client";

import { useDocumentMessages } from "@/hooks/use-document-messages";
import { Button } from "@/components/ui/button";

type ErrorFallbackProps = {
  title?: string;
  description?: string;
  onRetry: () => void;
};

/** Friendly error state with a retry action, used by error.tsx boundaries. */
export const ErrorFallback = ({
  title,
  description,
  onRetry,
}: ErrorFallbackProps) => {
  const { t } = useDocumentMessages();
  return (
    <div
      role="alert"
      className="mx-auto flex max-w-md flex-1 flex-col items-center justify-center gap-3 p-8 text-center"
    >
      <h2 className="text-xl font-semibold">{title ?? t.common.errorTitle}</h2>
      <p className="text-muted-foreground text-sm text-pretty">
        {description ?? t.common.errorBody}
      </p>
      <Button onClick={onRetry}>{t.common.tryAgain}</Button>
    </div>
  );
};
