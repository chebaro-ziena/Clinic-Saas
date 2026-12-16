import { connection } from "next/server";
import { LocaleProvider } from "@/lib/i18n/client";
import { getMessages } from "@/lib/i18n/server";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/feedback/form-skeleton";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { AcceptInviteButton } from "@/features/team/components/accept-invite-button";
import { inviteTokenSchema } from "@/features/team/schemas";
import { getInvitationPreview } from "@/features/team/service";
import { getSessionUser } from "@/lib/auth/guards";

export const generateMetadata = async (): Promise<Metadata> => {
  await connection();
  const { t } = await getMessages();
  return { title: t.dash.invite.title, robots: { index: false } };
};

const InviteDetails = async ({
  params,
}: {
  params: PageProps<"/invite/[token]">["params"];
}) => {
  const { token } = await params;
  // Reads the session first: it calls connection(), which must precede DB work.
  const user = await getSessionUser();
  const parsed = inviteTokenSchema.safeParse(token);
  const preview = parsed.success
    ? await getInvitationPreview(parsed.data)
    : { status: "not_found" as const };
  const { locale, t } = await getMessages();
  const iv = t.dash.invite;
  const deadInvite: Record<string, string> = {
    expired: iv.expired,
    revoked: iv.revoked,
    accepted: iv.accepted,
    not_found: iv.notFound,
  };

  if (preview.status !== "valid" || !preview.role || !preview.email) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>{iv.unavailable}</CardTitle>
          <CardDescription>{deadInvite[preview.status]}</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const signInHref = `/sign-in?callbackUrl=${encodeURIComponent(`/invite/${token}`)}`;
  const wrongAccount =
    user?.email && user.email.toLowerCase() !== preview.email;

  return (
    <Card>
      <CardHeader>
        <CardTitle>{iv.join(preview.clinicName ?? "")}</CardTitle>
        <CardDescription>
          {iv.invitedAs} <strong>{t.dash.roles[preview.role]}</strong>{" "}
          {iv.using(preview.email)}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {!user && (
          <Link href={signInHref} className={buttonVariants()}>
            {iv.signInToAccept(preview.email)}
          </Link>
        )}
        {user && wrongAccount && (
          <p className="text-sm">
            {iv.wrongAccount(user.email ?? "", preview.email)}
          </p>
        )}
        {user && !wrongAccount && parsed.success && (
          <LocaleProvider locale={locale}>
            <AcceptInviteButton token={parsed.data} />
          </LocaleProvider>
        )}
      </CardContent>
    </Card>
  );
};

export default function InvitePage({ params }: PageProps<"/invite/[token]">) {
  return (
    <main className="mx-auto w-full max-w-md px-6 py-16">
      <Suspense fallback={<FormSkeleton />}>
        <InviteDetails params={params} />
      </Suspense>
    </main>
  );
}
