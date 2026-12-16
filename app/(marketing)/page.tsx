import Link from "next/link";
import { Suspense } from "react";
import { TextSkeleton } from "@/components/feedback/text-skeleton";
import { LocaleSwitcherSlot } from "@/components/layout/locale-switcher-server";
import { buttonVariants } from "@/components/ui/button";
import { getMessages } from "@/lib/i18n/server";

const Hero = async () => {
  const { t } = await getMessages();
  return (
    <>
      <h1 className="text-4xl font-semibold text-balance">{t.home.title}</h1>
      <p className="text-muted-foreground text-pretty">{t.home.lead}</p>
      <div className="flex flex-wrap justify-center gap-2">
        <Link href="/sign-in" className={buttonVariants()}>
          {t.home.cta}
        </Link>
        <Link href="/portal" className={buttonVariants({ variant: "outline" })}>
          {t.home.myAppointments}
        </Link>
      </div>
    </>
  );
};

export default function HomePage() {
  return (
    <>
      <div className="flex justify-end p-4">
        <LocaleSwitcherSlot />
      </div>
      <main className="mx-auto flex max-w-3xl flex-1 flex-col items-center justify-center gap-6 p-8 text-center">
        <Suspense fallback={<TextSkeleton className="h-24 w-full max-w-lg" />}>
          <Hero />
        </Suspense>
      </main>
    </>
  );
}
