import { PageSkeleton } from "@/components/feedback/page-skeleton";

export default function PublicBookingLoading() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 p-4 sm:p-8">
      <PageSkeleton rows={3} />
    </main>
  );
}
