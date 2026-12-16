import Link from "next/link";
import { Suspense } from "react";
import { TextSkeleton } from "@/components/feedback/text-skeleton";
import { buttonVariants } from "@/components/ui/button";
import { getMessages } from "@/lib/i18n/server";

const NotFoundContent = async () => {
  const { t } = await getMessages();
  return (
    <>
      <h1 className="text-xl font-semibold">{t.booking.notFoundTitle}</h1>
      <p className="text-muted-foreground text-sm text-pretty">
        {t.booking.notFoundBody}
      </p>
      <Link href="/" className={buttonVariants({ variant: "outline" })}>
        {t.common.goHome}
      </Link>
    </>
  );
};

export default function ClinicNotFound() {
  return (
    <main className="mx-auto flex max-w-md flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
      <Suspense fallback={<TextSkeleton />}>
        <NotFoundContent />
      </Suspense>
    </main>
  );
}
