import Link from "next/link";
import { Suspense } from "react";
import { TextSkeleton } from "@/components/feedback/text-skeleton";
import { DashboardNav } from "@/components/layout/dashboard-nav";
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
          <SignOutButton />
        </div>
        <div className="mx-auto w-full max-w-5xl px-4 pb-2">
          {/* usePathname() reads the URL, so dynamic routes need a boundary. */}
          <Suspense fallback={<TextSkeleton className="my-1.5 h-6 w-96" />}>
            <DashboardNav />
          </Suspense>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-6 py-8">
        {children}
      </main>
    </div>
  );
}
