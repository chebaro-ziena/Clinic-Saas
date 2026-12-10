import { signOut } from "@/lib/auth";
import { Button } from "@/components/ui/button";

const handleSignOut = async () => {
  "use server";
  await signOut({ redirectTo: "/" });
};

export const SignOutButton = () => (
  <form action={handleSignOut}>
    <Button variant="ghost" size="sm" type="submit">
      Sign out
    </Button>
  </form>
);
