"use client";

import { LanguagesIcon } from "lucide-react";
import { useTransition } from "react";
import { Button } from "@/components/ui/button";
import { setLocaleAction } from "@/features/preferences/actions";
import { dirOf, LOCALE_NAMES, type Locale } from "@/lib/i18n/config";

type LocaleSwitcherProps = { locale: Locale };

/** Switches to the other language and flips the page direction at once. */
export const LocaleSwitcher = ({ locale }: LocaleSwitcherProps) => {
  const [pending, startTransition] = useTransition();
  const next: Locale = locale === "ar" ? "en" : "ar";
  const switchLocale = () =>
    startTransition(async () => {
      await setLocaleAction(next);
      document.documentElement.lang = next;
      document.documentElement.dir = dirOf(next);
    });
  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={switchLocale}
      disabled={pending}
      lang={next}
    >
      <LanguagesIcon aria-hidden />
      {LOCALE_NAMES[next]}
    </Button>
  );
};
