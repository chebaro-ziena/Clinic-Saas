import { z } from "zod";

export type FieldErrors = Partial<Record<string, string[]>>;

/** Result returned by every form Server Action (consumed by useActionState). */
export type ActionState =
  | { status: "idle" }
  | { status: "success"; message: string }
  | {
      status: "error";
      message: string;
      fieldErrors?: FieldErrors;
      /** Submitted values, so the form can keep user input after an error. */
      values?: Record<string, string>;
    };

export const idleState: ActionState = { status: "idle" };

export const successState = (message: string): ActionState => ({
  status: "success",
  message,
});

export const errorState = (
  message: string,
  extra: { fieldErrors?: FieldErrors; formData?: FormData } = {},
): ActionState => ({
  status: "error",
  message,
  fieldErrors: extra.fieldErrors,
  values: extra.formData ? formDataToValues(extra.formData) : undefined,
});

export const validationErrorState = (
  error: z.ZodError,
  formData: FormData,
): ActionState =>
  errorState("Please fix the highlighted fields.", {
    fieldErrors: z.flattenError(error).fieldErrors,
    formData,
  });

const formDataToValues = (formData: FormData): Record<string, string> =>
  Object.fromEntries(
    [...formData.entries()]
      .filter(
        (entry): entry is [string, string] => typeof entry[1] === "string",
      )
      .filter(([key]) => !key.startsWith("$ACTION")),
  );

/** Reads a submitted value back after an error, falling back to the stored value. */
export const valueOr = (
  state: ActionState,
  field: string,
  fallback: string | number | null | undefined,
): string => {
  if (state.status === "error" && state.values && field in state.values) {
    return state.values[field] ?? "";
  }
  return fallback === null || fallback === undefined ? "" : String(fallback);
};

export const fieldError = (
  state: ActionState,
  field: string,
): string | undefined =>
  state.status === "error" ? state.fieldErrors?.[field]?.[0] : undefined;
