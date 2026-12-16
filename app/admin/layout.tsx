import { LocaleSwitcherSlot } from "@/components/layout/locale-switcher-server";
import Link from "next/link";
import { SignOutButton } from "@/components/layout/sign-out-button";

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <div className="flex flex-1 flex-col">
      <header className="border-b">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-6 py-3">
          <Link href="/admin" className="font-semibold">
            ClinicSaas · Admin
          </Link>
          <LocaleSwitcherSlot />
          <SignOutButton />
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-6 py-8">
        {children}
      </main>
    </div>
  );
}
