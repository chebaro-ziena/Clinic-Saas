import { PageSkeleton } from "@/components/feedback/page-skeleton";

export default function BookingConfirmedLoading() {
  return (
    <main className="flex flex-1 items-start justify-center p-4 sm:p-10">
      <div className="w-full max-w-md">
        <PageSkeleton rows={2} />
      </div>
    </main>
  );
}
