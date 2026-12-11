"use client";

import { useActionState } from "react";
import type { FormState } from "@/lib/forms";
import { EMPTY_FORM_STATE } from "@/lib/forms";

type Reference = { id: string; name: string };

export function FeeItemForm({
  action,
  academicYears,
  classes,
  currency,
}: {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  academicYears: Reference[];
  classes: Reference[];
  currency: string;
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
          Fee item added.
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="name">Name</label>
          <input className="input" id="name" name="name" maxLength={80} required placeholder="Tuition" />
          {error("name") ? <p className="field-error">{error("name")}</p> : null}
        </div>
        <div>
          <label className="label" htmlFor="amount">Amount ({currency})</label>
          <input
            className="input"
            id="amount"
            name="amount"
            inputMode="decimal"
            required
            placeholder="25000.00"
            maxLength={20}
          />
          <p className="hint">One term, per learner. Use 2 decimals at most.</p>
          {error("amount") ? <p className="field-error">{error("amount")}</p> : null}
        </div>
        <div>
          <label className="label" htmlFor="academicYearId">Academic year</label>
          <select className="input" id="academicYearId" name="academicYearId" defaultValue="">
            <option value="">Any year</option>
            {academicYears.map((year) => (
              <option key={year.id} value={year.id}>{year.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="schoolClassId">Class</label>
          <select className="input" id="schoolClassId" name="schoolClassId" defaultValue="">
            <option value="">All classes</option>
            {classes.map((schoolClass) => (
              <option key={schoolClass.id} value={schoolClass.id}>{schoolClass.name}</option>
            ))}
          </select>
        </div>
      </div>

      <button className="btn btn-primary" type="submit" disabled={pending}>
        {pending ? "Saving…" : "Add fee item"}
      </button>
    </form>
  );
}
