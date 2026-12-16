import { TextSkeleton } from "@/components/feedback/text-skeleton";
import { LocaleSwitcherSlot } from "@/components/layout/locale-switcher-server";
import { getMessages } from "@/lib/i18n/server";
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
  const { t } = await getMessages();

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
      <p className="text-muted-foreground text-sm">{t.signIn.noProvider}</p>
    );
  }

  return (
    <>
      {hasEmail && (
        <form action={signInWithEmail} className="flex flex-col gap-2">
          <Label htmlFor="email">{t.signIn.email}</Label>
          <Input id="email" name="email" type="email" required />
          <Button type="submit">{t.signIn.magicLink}</Button>
        </form>
      )}
      {hasGoogle && (
        <form action={signInWithGoogle}>
          <Button type="submit" variant="outline" className="w-full">
            {t.signIn.google}
          </Button>
        </form>
      )}
    </>
  );
};

const SignInHeading = async () => {
  const { t } = await getMessages();
  return (
    <>
      <CardTitle>{t.signIn.title}</CardTitle>
      <CardDescription>{t.signIn.description}</CardDescription>
    </>
  );
};

export default function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 p-8">
      <LocaleSwitcherSlot />
      <Card className="w-full max-w-sm">
        <CardHeader>
          <Suspense fallback={<TextSkeleton />}>
            <SignInHeading />
          </Suspense>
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
