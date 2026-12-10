import { FormSkeleton } from "@/components/feedback/form-skeleton";

export default function SignInLoading() {
  return (
    <main className="flex flex-1 items-center justify-center p-8">
      <div className="w-full max-w-sm">
        <FormSkeleton />
      </div>
    </main>
  );
}
