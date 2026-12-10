import { Skeleton } from "@/components/ui/skeleton";

type TableSkeletonProps = { rows?: number };

/** Header + table placeholder for list pages. */
export const TableSkeleton = ({ rows = 4 }: TableSkeletonProps) => (
  <div role="status" aria-label="Loading" className="flex flex-col gap-6">
    <div className="flex items-end justify-between gap-4">
      <div className="flex flex-col gap-2">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-4 w-72" />
      </div>
      <Skeleton className="h-9 w-32" />
    </div>
    <div className="flex flex-col gap-px overflow-hidden rounded-lg border">
      {Array.from({ length: rows + 1 }, (_, index) => (
        <Skeleton key={index} className="h-12 rounded-none" />
      ))}
    </div>
  </div>
);
