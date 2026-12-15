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
import { ROLE_LABELS } from "@/lib/auth/permissions";

export const metadata: Metadata = {
  title: "Team invitation",
  robots: { index: false },
};

const DEAD_INVITE: Record<string, string> = {
  expired: "This invitation has expired. Ask the clinic for a new one.",
  revoked: "This invitation was revoked.",
  accepted: "This invitation was already used.",
  not_found: "This invitation link is not valid.",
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

  if (preview.status !== "valid" || !preview.role || !preview.email) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Invitation unavailable</CardTitle>
          <CardDescription>{DEAD_INVITE[preview.status]}</CardDescription>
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
        <CardTitle>Join {preview.clinicName}</CardTitle>
        <CardDescription>
          You were invited as <strong>{ROLE_LABELS[preview.role]}</strong> using{" "}
          {preview.email}.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {!user && (
          <Link href={signInHref} className={buttonVariants()}>
            Sign in as {preview.email} to accept
          </Link>
        )}
        {user && wrongAccount && (
          <p className="text-sm">
            You are signed in as {user.email}. This invitation is for{" "}
            {preview.email}. Sign out and sign in with that address.
          </p>
        )}
        {user && !wrongAccount && parsed.success && (
          <AcceptInviteButton token={parsed.data} />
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
