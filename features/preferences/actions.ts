"use server";

import { cookies } from "next/headers";
import { LOCALE_COOKIE, LOCALE_COOKIE_MAX_AGE } from "@/lib/i18n/config";
import { localeSchema } from "./schemas";

/**
 * Saves the UI language. Public: it only sets the visitor's own cookie, so it
 * needs no session. Setting a cookie in an action re-renders the page.
 */
export const setLocaleAction = async (value: string): Promise<void> => {
  const locale = localeSchema.parse(value);
  (await cookies()).set(LOCALE_COOKIE, locale, {
    path: "/",
    maxAge: LOCALE_COOKIE_MAX_AGE,
    sameSite: "lax",
  });
};
