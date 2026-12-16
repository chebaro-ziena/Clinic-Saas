import type { ReactNode } from "react";
import { LocaleProvider } from "./client";
import { getLocale } from "./server";

/** Reads the language (request data): render it under a Suspense boundary. */
export const LocaleProviderServer = async ({
  children,
}: {
  children: ReactNode;
}) => <LocaleProvider locale={await getLocale()}>{children}</LocaleProvider>;
