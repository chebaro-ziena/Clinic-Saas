"use client";

import { useEffect } from "react";
import { useDocumentMessages } from "@/hooks/use-document-messages";
import { ErrorFallback } from "@/components/feedback/error-fallback";

export default function PublicBookingError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  const { t } = useDocumentMessages();
  useEffect(() => {
    console.error(error);
  }, [error]);

  return <ErrorFallback description={t.booking.loadError} onRetry={retry} />;
}
