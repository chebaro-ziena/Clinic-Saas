"use client";

import { useEffect } from "react";
import { useMessages } from "@/lib/i18n/client";
import { ErrorFallback } from "@/components/feedback/error-fallback";

export default function PublicBookingError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  const { t } = useMessages();
  useEffect(() => {
    console.error(error);
  }, [error]);

  return <ErrorFallback description={t.booking.loadError} onRetry={retry} />;
}
