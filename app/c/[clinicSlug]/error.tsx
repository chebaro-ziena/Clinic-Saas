"use client";

import { useEffect } from "react";
import { ErrorFallback } from "@/components/feedback/error-fallback";

export default function PublicBookingError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <ErrorFallback
      description="We couldn't load the booking page. Please try again."
      onRetry={retry}
    />
  );
}
