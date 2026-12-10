"use client";

import { useEffect } from "react";
import { ErrorFallback } from "@/components/feedback/error-fallback";

export default function DashboardError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return <ErrorFallback onRetry={retry} />;
}
