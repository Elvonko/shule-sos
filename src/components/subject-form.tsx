"use client";

import { useActionState } from "react";
import { EMPTY_FORM_STATE, type FormState } from "@/lib/forms";

export function SubjectForm({
  action,
}: {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
}) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(
    action,
    EMPTY_FORM_STATE,
  );
  const error = (name: string) => state.fieldErrors?.[name]?.[0];

  return (
    <form action={formAction} className="space-y-4" noValidate>
      {state.error ? (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {state.error}
        </div>
      ) : null}
      {state.saved ? (
        <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          Subject saved.
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="subject-name">Subject name</label>
          <input className="input" id="subject-name" name="name" required maxLength={60} placeholder="Mathematics" />
          {error("name") ? <p className="field-error">{error("name")}</p> : null}
        </div>
        <div>
          <label className="label" htmlFor="subject-code">Code (optional)</label>
          <input className="input" id="subject-code" name="code" maxLength={12} placeholder="MAT" />
          {error("code") ? <p className="field-error">{error("code")}</p> : null}
        </div>
      </div>

      <button className="btn btn-primary" type="submit" disabled={pending}>
        {pending ? "Saving…" : "Save subject"}
      </button>
    </form>
  );
}
