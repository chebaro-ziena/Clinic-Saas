"use client";

import { Button } from "@/components/ui/button";

type ErrorFallbackProps = {
  title?: string;
  description?: string;
  onRetry: () => void;
};

/** Friendly error state with a retry action, used by error.tsx boundaries. */
export const ErrorFallback = ({
  title = "Something went wrong",
  description = "Please try again. If the problem continues, contact support.",
  onRetry,
}: ErrorFallbackProps) => (
  <div
    role="alert"
    className="mx-auto flex max-w-md flex-1 flex-col items-center justify-center gap-3 p-8 text-center"
  >
    <h2 className="text-xl font-semibold">{title}</h2>
    <p className="text-muted-foreground text-sm text-pretty">{description}</p>
    <Button onClick={onRetry}>Try again</Button>
  </div>
);
