import { Suspense } from "react";
import { PageSkeleton } from "@/components/feedback/page-skeleton";
import { LocaleSwitcherSlot } from "@/components/layout/locale-switcher-server";
import { LandingShowcase } from "@/features/landing/components/landing-showcase";
import { getMessages } from "@/lib/i18n/server";

const Landing = async () => {
  const { t } = await getMessages();
  return <LandingShowcase text={t.home} />;
};

export default function HomePage() {
  return (
    <>
      <div className="flex justify-end p-4">
        <LocaleSwitcherSlot />
      </div>
      <main className="flex flex-1 flex-col">
        <Suspense fallback={<PageSkeleton rows={4} />}>
          <Landing />
        </Suspense>
      </main>
    </>
  );
}
