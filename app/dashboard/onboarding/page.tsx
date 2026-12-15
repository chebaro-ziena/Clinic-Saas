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

  return (
    <main className="flex flex-1 items-start justify-center p-6 sm:p-10">
      <Card className="w-full max-w-xl">
        <CardHeader>
          <CardTitle className="text-xl">Set up your clinic</CardTitle>
          <CardDescription>
            Takes a minute. You can change everything later in Settings.
          </CardDescription>
          <p className="text-muted-foreground text-sm">
            Here to manage an appointment you booked?{" "}
            <Link href="/portal" className="underline">
              Go to My appointments
            </Link>
            .
          </p>
        </CardHeader>
        <CardContent>
          <OnboardingForm
            defaultDoctorName={user.name ?? ""}
            appUrl={appUrl()}
          />
        </CardContent>
      </Card>
    </main>
  );
}
