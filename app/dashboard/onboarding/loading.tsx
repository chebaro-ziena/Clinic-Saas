import { FormSkeleton } from "@/components/feedback/form-skeleton";

export default function OnboardingLoading() {
  return (
    <main className="flex flex-1 items-start justify-center p-6 sm:p-10">
      <div className="w-full max-w-xl">
        <FormSkeleton fields={5} />
      </div>
    </main>
  );
}
