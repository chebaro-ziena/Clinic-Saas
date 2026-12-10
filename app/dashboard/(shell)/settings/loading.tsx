import { FormSkeleton } from "@/components/feedback/form-skeleton";
import { Skeleton } from "@/components/ui/skeleton";

export default function SettingsLoading() {
  return (
    <div className="flex flex-col gap-6">
      <Skeleton className="h-8 w-48" />
      <FormSkeleton fields={6} />
    </div>
  );
}
