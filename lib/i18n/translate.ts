import type { ActionState, FieldErrors } from "@/lib/actions/action-state";
import { LOCALES, type Locale } from "./config";
import { ar } from "./messages/ar";
import { en, type Messages } from "./messages/en";

const MESSAGES: Record<Locale, Messages> = { en, ar };

export const messagesFor = (locale: Locale): Messages => MESSAGES[locale];

/** A server message in `locale`, by its English text; unknown text is kept. */
export const translateMessage = (message: string, locale: Locale): string => {
  const { errors, errorPatterns } = MESSAGES[locale];
  const exact = errors[message];
  if (exact !== undefined) return exact;
  for (const { pattern, translate } of errorPatterns) {
    const match = message.match(pattern);
    if (match) return translate(match);
  }
  return message;
};

const translateFieldErrors = (
  fieldErrors: FieldErrors,
  locale: Locale,
): FieldErrors =>
  Object.fromEntries(
    Object.entries(fieldErrors).map(([field, messages]) => [
      field,
      messages?.map((message) => translateMessage(message, locale)),
    ]),
  );

/** Translates an action result for the visitor; values are left untouched. */
export const translateState = (
  state: ActionState,
  locale: Locale,
): ActionState => {
  if (state.status === "idle") return state;
  if (state.status === "success") {
    return { ...state, message: translateMessage(state.message, locale) };
  }
  return {
    ...state,
    message: translateMessage(state.message, locale),
    fieldErrors:
      state.fieldErrors && translateFieldErrors(state.fieldErrors, locale),
  };
};

/** Every language with a value for every English server message it lists. */
export const untranslatedMessages = (messages: readonly string[]) =>
  LOCALES.filter((locale) => locale !== "en").flatMap((locale) =>
    messages
      .filter((message) => !(message in MESSAGES[locale].errors))
      .map((message) => `${locale}: ${message}`),
  );
