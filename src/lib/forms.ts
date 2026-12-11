export type FormState = {
  error?: string;
  fieldErrors?: Record<string, string[]>;
  saved?: boolean;
};

export const EMPTY_FORM_STATE: FormState = {};
