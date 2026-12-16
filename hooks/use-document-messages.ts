"use client";

import { useSyncExternalStore } from "react";
import { DEFAULT_LOCALE, isLocale, type Locale } from "@/lib/i18n/config";
import type { Messages } from "@/lib/i18n/messages/en";
import { messagesFor } from "@/lib/i18n/translate";

const subscribe = (onChange: () => void) => {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributeFilter: ["lang"] });
  return () => observer.disconnect();
};

const readLocale = (): Locale => {
  const lang = document.documentElement.lang;
  return isLocale(lang) ? lang : DEFAULT_LOCALE;
};

/**
 * The page language from `<html lang>` (set by the head script), for client
 * components that get no messages from the server, such as error boundaries.
 */
export const useDocumentMessages = (): { locale: Locale; t: Messages } => {
  const locale = useSyncExternalStore(
    subscribe,
    readLocale,
    () => DEFAULT_LOCALE,
  );
  return { locale, t: messagesFor(locale) };
};
