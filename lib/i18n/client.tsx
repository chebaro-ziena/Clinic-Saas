"use client";

import {
  createContext,
  useActionState,
  useContext,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import type { ActionState } from "@/lib/actions/action-state";
import { DEFAULT_LOCALE, isLocale, type Locale } from "./config";
import type { Messages } from "./messages/en";
import { messagesFor, translateState } from "./translate";

const LocaleContext = createContext<Locale | null>(null);

/** Gives client components the visitor's language (only the code crosses the wire). */
export const LocaleProvider = ({
  locale,
  children,
}: {
  locale: Locale;
  children: ReactNode;
}) => <LocaleContext value={locale}>{children}</LocaleContext>;

const subscribe = (onChange: () => void) => {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributeFilter: ["lang"] });
  return () => observer.disconnect();
};

const readDocumentLocale = (): Locale => {
  const lang = document.documentElement.lang;
  return isLocale(lang) ? lang : DEFAULT_LOCALE;
};

/**
 * Messages in the visitor's language: from the nearest LocaleProvider, or
 * from `<html lang>` (set by the head script) where there is none, such as
 * error boundaries outside a provider.
 */
export const useMessages = (): { locale: Locale; t: Messages } => {
  const provided = useContext(LocaleContext);
  const fromDocument = useSyncExternalStore(
    subscribe,
    readDocumentLocale,
    () => DEFAULT_LOCALE,
  );
  const locale = provided ?? fromDocument;
  return { locale, t: messagesFor(locale) };
};

/** `useActionState` whose messages and field errors are shown in the visitor's language. */
export const useLocalizedActionState = <P,>(
  action: (state: ActionState, payload: P) => Promise<ActionState>,
  initialState: ActionState,
) => {
  const [state, dispatch, pending] = useActionState(action, initialState);
  const { locale } = useMessages();
  const translated = useMemo(
    () => translateState(state, locale),
    [state, locale],
  );
  return [translated, dispatch, pending] as const;
};
