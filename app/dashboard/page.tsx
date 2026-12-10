import { Suspense } from "react";
import { signOut } from "@/lib/auth";
import { requireUser } from "@/lib/auth/guards";
import { TextSkeleton } from "@/components/feedback/text-skeleton";
import { Button } from "@/components/ui/button";

const SignedInAs = async () => {
  const user = await requireUser();
  return <p className="text-muted-foreground">Signed in as {user.email}</p>;
};

const handleSignOut = async () => {
  "use server";
  await signOut({ redirectTo: "/" });
};

export default function DashboardPage() {
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-col gap-4 p-8">
      <h1 className="text-2xl font-semibold">Dashboard</h1>
      <Suspense fallback={<TextSkeleton />}>
        <SignedInAs />
      </Suspense>
      <form action={handleSignOut}>
        <Button variant="outline" type="submit">
          Sign out
        </Button>
      </form>
    </main>
  );
}
