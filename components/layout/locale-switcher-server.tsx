import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { getLocale } from "@/lib/i18n/server";
import { LocaleSwitcher } from "./locale-switcher";

const LocaleSwitcherLoader = async () => (
  <LocaleSwitcher locale={await getLocale()} />
);

/** Language switcher for any header; reads the cookie under its own Suspense. */
export const LocaleSwitcherSlot = () => (
  <Suspense fallback={<Skeleton className="h-8 w-20" />}>
    <LocaleSwitcherLoader />
  </Suspense>
);
