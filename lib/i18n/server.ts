import "server-only";
import { cookies, headers } from "next/headers";
import { LOCALE_COOKIE, negotiateLocale, type Locale } from "./config";
import { messagesFor } from "./translate";
import type { Messages } from "./messages/en";

/** The visitor's language. Reads the request: call under a Suspense boundary. */
export const getLocale = async (): Promise<Locale> => {
  const cookieStore = await cookies();
  const headerList = await headers();
  return negotiateLocale(
    cookieStore.get(LOCALE_COOKIE)?.value,
    headerList.get("accept-language"),
  );
};

export const getMessages = async (): Promise<{
  locale: Locale;
  t: Messages;
}> => {
  const locale = await getLocale();
  return { locale, t: messagesFor(locale) };
};
