import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

type TextSkeletonProps = {
  className?: string;
};

/** Single-line placeholder for a short piece of streamed text. */
export const TextSkeleton = ({ className }: TextSkeletonProps) => (
  <Skeleton
    role="status"
    aria-label="Loading"
    className={cn("h-4 w-56", className)}
  />
);
