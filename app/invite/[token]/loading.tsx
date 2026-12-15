import { FormSkeleton } from "@/components/feedback/form-skeleton";

export default function InviteLoading() {
  return (
    <main className="mx-auto w-full max-w-md px-6 py-16">
      <FormSkeleton />
    </main>
  );
}
