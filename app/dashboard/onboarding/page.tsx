import { LocaleProvider } from "@/lib/i18n/client";
import { getMessages } from "@/lib/i18n/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { OnboardingForm } from "@/features/clinic/components/onboarding-form";
import { appUrl } from "@/lib/app-url";
import { getActiveMembership, requireUser } from "@/lib/auth/guards";

export default async function OnboardingPage() {
  const user = await requireUser();
  if (await getActiveMembership(user.id)) redirect("/dashboard");
  const { locale, t } = await getMessages();
  const o = t.dash.onboarding;

  return (
    <main className="flex flex-1 items-start justify-center p-6 sm:p-10">
      <Card className="w-full max-w-xl">
        <CardHeader>
          <CardTitle className="text-xl">{o.title}</CardTitle>
          <CardDescription>{o.description}</CardDescription>
          <p className="text-muted-foreground text-sm">
            {o.patientHint}{" "}
            <Link href="/portal" className="underline">
              {o.patientLink}
            </Link>
            .
          </p>
        </CardHeader>
        <CardContent>
          <LocaleProvider locale={locale}>
            <OnboardingForm
              defaultDoctorName={user.name ?? ""}
              appUrl={appUrl()}
            />
          </LocaleProvider>
        </CardContent>
      </Card>
    </main>
  );
}
