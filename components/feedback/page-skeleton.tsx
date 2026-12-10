import { Skeleton } from "@/components/ui/skeleton";

type PageSkeletonProps = {
  /** Number of placeholder content rows under the header. */
  rows?: number;
};

/** Full-page loading placeholder: title, subtitle and content rows. */
export const PageSkeleton = ({ rows = 3 }: PageSkeletonProps) => (
  <div
    role="status"
    aria-label="Loading"
    className="flex w-full flex-col gap-4"
  >
    <Skeleton className="h-8 w-48" />
    <Skeleton className="h-4 w-72" />
    <div className="mt-4 flex flex-col gap-3">
      {Array.from({ length: rows }, (_, index) => (
        <Skeleton key={index} className="h-16 w-full" />
      ))}
    </div>
  </div>
);
