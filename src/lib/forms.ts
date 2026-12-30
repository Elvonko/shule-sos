export type FormState = {
  error?: string;
  fieldErrors?: Record<string, string[]>;
  saved?: boolean;
  imported?: number;
  skipped?: number;
  errors?: Array<{ row: number; admissionNo: string; message: string }>;
};

export const EMPTY_FORM_STATE: FormState = {};
