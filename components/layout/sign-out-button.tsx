import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { getMessages } from "@/lib/i18n/server";
import { signOut } from "@/lib/auth";
import { Button } from "@/components/ui/button";

const handleSignOut = async () => {
  "use server";
  await signOut({ redirectTo: "/" });
};

const SignOutForm = async () => {
  const { t } = await getMessages();
  return (
    <form action={handleSignOut}>
      <Button variant="ghost" size="sm" type="submit">
        {t.common.signOut}
      </Button>
    </form>
  );
};

/** Labelled in the visitor's language, so it reads the request under Suspense. */
export const SignOutButton = () => (
  <Suspense fallback={<Skeleton className="h-8 w-20" />}>
    <SignOutForm />
  </Suspense>
);
