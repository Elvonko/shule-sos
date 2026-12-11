"use client";

import { useActionState } from "react";
import { CAPITATION_LEVEL_LABELS, CAPITATION_LEVELS } from "@/lib/capitation";
import { EMPTY_FORM_STATE, type FormState } from "@/lib/forms";

type Reference = { id: string; name: string };

export function CapitationRateForm({
  action,
  academicYears,
  currency,
  defaultYearId,
}: {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  academicYears: Reference[];
  currency: string;
  defaultYearId?: string;
}) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(action, EMPTY_FORM_STATE);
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
          Rate saved.
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="academicYearId">Academic year</label>
          <select className="input" id="academicYearId" name="academicYearId" defaultValue={defaultYearId ?? ""} required>
            <option value="">Choose a year</option>
            {academicYears.map((year) => (
              <option key={year.id} value={year.id}>{year.name}</option>
            ))}
          </select>
          {error("academicYearId") ? <p className="field-error">{error("academicYearId")}</p> : null}
        </div>
        <div>
          <label className="label" htmlFor="level">Level</label>
          <select className="input" id="level" name="level" required defaultValue="PRIMARY">
            {CAPITATION_LEVELS.map((level) => (
              <option key={level} value={level}>{CAPITATION_LEVEL_LABELS[level]}</option>
            ))}
          </select>
          {error("level") ? <p className="field-error">{error("level")}</p> : null}
        </div>
        <div>
          <label className="label" htmlFor="amount">Amount per learner ({currency})</label>
          <input className="input" id="amount" name="amount" inputMode="decimal" required placeholder="1420.00" maxLength={20} />
          <p className="hint">Annual or per-disbursement amount as configured by the school.</p>
          {error("amount") ? <p className="field-error">{error("amount")}</p> : null}
        </div>
        <div>
          <label className="label" htmlFor="notes">Notes (optional)</label>
          <input className="input" id="notes" name="notes" maxLength={300} placeholder="e.g. MoE 2026 rate" />
          {error("notes") ? <p className="field-error">{error("notes")}</p> : null}
        </div>
      </div>

      <button className="btn btn-primary" type="submit" disabled={pending}>
        {pending ? "Saving…" : "Save rate"}
      </button>
    </form>
  );
}
