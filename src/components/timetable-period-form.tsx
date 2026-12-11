"use client";

import { useActionState } from "react";
import { EMPTY_FORM_STATE, type FormState } from "@/lib/forms";

export function TimetablePeriodForm({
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
          Period saved.
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label className="label" htmlFor="period-name">Period name</label>
          <input className="input" id="period-name" name="name" required maxLength={40} placeholder="Period 1" />
          {error("name") ? <p className="field-error">{error("name")}</p> : null}
        </div>
        <div>
          <label className="label" htmlFor="period-start">Starts</label>
          <input className="input" id="period-start" name="startTime" type="time" required defaultValue="08:00" />
          {error("startTime") ? <p className="field-error">{error("startTime")}</p> : null}
        </div>
        <div>
          <label className="label" htmlFor="period-end">Ends</label>
          <input className="input" id="period-end" name="endTime" type="time" required defaultValue="08:40" />
          {error("endTime") ? <p className="field-error">{error("endTime")}</p> : null}
        </div>
      </div>
      <p className="hint">Periods cannot overlap. Break and lunch slots can be added as periods too.</p>

      <button className="btn btn-primary" type="submit" disabled={pending}>
        {pending ? "Saving…" : "Save period"}
      </button>
    </form>
  );
}
