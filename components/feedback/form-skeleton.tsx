import { Skeleton } from "@/components/ui/skeleton";

type FormSkeletonProps = {
  /** Number of label + input pairs. */
  fields?: number;
};

/** Placeholder for a form: label/input pairs followed by a submit button. */
export const FormSkeleton = ({ fields = 1 }: FormSkeletonProps) => (
  <div role="status" aria-label="Loading" className="flex flex-col gap-2">
    {Array.from({ length: fields }, (_, index) => (
      <div key={index} className="flex flex-col gap-2">
        <Skeleton className="h-4 w-16" />
        <Skeleton className="h-9 w-full" />
      </div>
    ))}
    <Skeleton className="mt-2 h-9 w-full" />
  </div>
);
