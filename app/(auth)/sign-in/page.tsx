import { Suspense } from "react";
import { signIn } from "@/lib/auth";
import { FormSkeleton } from "@/components/feedback/form-skeleton";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const DEFAULT_REDIRECT = "/dashboard";

const toSafeRedirect = (value: unknown): string =>
  typeof value === "string" && value.startsWith("/") && !value.startsWith("//")
    ? value
    : DEFAULT_REDIRECT;

const SignInForms = async ({
  searchParams,
}: {
  searchParams: PageProps<"/sign-in">["searchParams"];
}) => {
  const { callbackUrl } = await searchParams;
  const redirectTo = toSafeRedirect(callbackUrl);
  const hasGoogle = Boolean(process.env.AUTH_GOOGLE_ID);
  const hasEmail = Boolean(process.env.AUTH_RESEND_KEY);

  const signInWithGoogle = async () => {
    "use server";
    await signIn("google", { redirectTo });
  };

  const signInWithEmail = async (formData: FormData) => {
    "use server";
    await signIn("resend", { email: formData.get("email"), redirectTo });
  };

  if (!hasEmail && !hasGoogle) {
    return (
      <p className="text-muted-foreground text-sm">
        No sign-in provider configured. Set AUTH_GOOGLE_* or AUTH_RESEND_KEY in
        .env.
      </p>
    );
  }

  return (
    <>
      {hasEmail && (
        <form action={signInWithEmail} className="flex flex-col gap-2">
          <Label htmlFor="email">Email</Label>
          <Input id="email" name="email" type="email" required />
          <Button type="submit">Send magic link</Button>
        </form>
      )}
      {hasGoogle && (
        <form action={signInWithGoogle}>
          <Button type="submit" variant="outline" className="w-full">
            Continue with Google
          </Button>
        </form>
      )}
    </>
  );
};

export default function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  return (
    <main className="flex flex-1 items-center justify-center p-8">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>Sign in</CardTitle>
          <CardDescription>Access your clinic dashboard</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <Suspense fallback={<FormSkeleton />}>
            <SignInForms searchParams={searchParams} />
          </Suspense>
        </CardContent>
      </Card>
    </main>
  );
}
