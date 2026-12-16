import { PageSkeleton } from "@/components/feedback/page-skeleton";
import { LocaleProviderServer } from "@/lib/i18n/provider-server";
import { LocaleSwitcherSlot } from "@/components/layout/locale-switcher-server";
import Link from "next/link";
import { Suspense } from "react";
import { TextSkeleton } from "@/components/feedback/text-skeleton";
import {
  BillingBanner,
  ClinicSwitcherServer,
  DashboardNavServer,
} from "@/components/layout/dashboard-nav-server";
import { SignOutButton } from "@/components/layout/sign-out-button";

export default function DashboardShellLayout({
  children,
}: LayoutProps<"/dashboard">) {
  return (
    <div className="flex flex-1 flex-col">
      <header className="border-b">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4 px-6 py-3">
          <Link href="/dashboard" className="font-semibold">
            ClinicSaas
          </Link>
          <div className="flex items-center gap-3">
            <Suspense fallback={null}>
              <ClinicSwitcherServer />
            </Suspense>
            <LocaleSwitcherSlot />
            <SignOutButton />
          </div>
        </div>
        <div className="mx-auto w-full max-w-5xl px-4 pb-2">
          {/* Reads the session and usePathname(), so it needs a boundary. */}
          <Suspense fallback={<TextSkeleton className="my-1.5 h-6 w-96" />}>
            <DashboardNavServer />
          </Suspense>
        </div>
      </header>
      <Suspense fallback={null}>
        <BillingBanner />
      </Suspense>
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-6 py-8">
        {/* Client forms read the language from this provider. */}
        <Suspense fallback={<PageSkeleton />}>
          <LocaleProviderServer>{children}</LocaleProviderServer>
        </Suspense>
      </main>
    </div>
  );
}
