import { Suspense } from "react";
import { TextSkeleton } from "@/components/feedback/text-skeleton";
import { LocaleSwitcherSlot } from "@/components/layout/locale-switcher-server";
import { getMessages } from "@/lib/i18n/server";
import Link from "next/link";
import { SignOutButton } from "@/components/layout/sign-out-button";

const PortalTitle = async () => (await getMessages()).t.portal.title;

export default function PortalLayout({ children }: LayoutProps<"/portal">) {
  return (
    <div className="flex flex-1 flex-col">
      <header className="border-b">
        <div className="mx-auto flex w-full max-w-3xl items-center justify-between gap-4 px-6 py-3">
          <Link href="/portal" className="font-semibold">
            <Suspense fallback={<TextSkeleton className="w-32" />}>
              <PortalTitle />
            </Suspense>
          </Link>
          <div className="flex items-center gap-1">
            <LocaleSwitcherSlot />
            <SignOutButton />
          </div>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-6 py-8">
        {children}
      </main>
    </div>
  );
}
