"use client";

import { useActionState } from "react";
import {
  CAPITATION_LEVEL_LABELS,
  CAPITATION_LEVELS,
  CAPITATION_TERM_LABELS,
  CAPITATION_TERMS,
} from "@/lib/capitation";
import { EMPTY_FORM_STATE, type FormState } from "@/lib/forms";

type Reference = { id: string; name: string };

export function CapitationDisbursementForm({
  action,
  academicYears,
  currency,
  defaultYearId,
  today,
}: {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  academicYears: Reference[];
  currency: string;
  defaultYearId?: string;
  today: string;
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
          Disbursement recorded.
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="d-year">Academic year</label>
          <select className="input" id="d-year" name="academicYearId" defaultValue={defaultYearId ?? ""} required>
            <option value="">Choose a year</option>
            {academicYears.map((year) => (
              <option key={year.id} value={year.id}>{year.name}</option>
            ))}
          </select>
          {error("academicYearId") ? <p className="field-error">{error("academicYearId")}</p> : null}
        </div>
        <div>
          <label className="label" htmlFor="d-level">Level</label>
          <select className="input" id="d-level" name="level" required defaultValue="PRIMARY">
            {CAPITATION_LEVELS.map((level) => (
              <option key={level} value={level}>{CAPITATION_LEVEL_LABELS[level]}</option>
            ))}
          </select>
          {error("level") ? <p className="field-error">{error("level")}</p> : null}
        </div>
        <div>
          <label className="label" htmlFor="term">Term (optional)</label>
          <select className="input" id="term" name="term" defaultValue="">
            <option value="">No term</option>
            {CAPITATION_TERMS.map((term) => (
              <option key={term} value={term}>{CAPITATION_TERM_LABELS[term]}</option>
            ))}
          </select>
          {error("term") ? <p className="field-error">{error("term")}</p> : null}
        </div>
        <div>
          <label className="label" htmlFor="receivedAt">Date received</label>
          <input className="input" id="receivedAt" name="receivedAt" type="date" required max={today} />
          {error("receivedAt") ? <p className="field-error">{error("receivedAt")}</p> : null}
        </div>
        <div>
          <label className="label" htmlFor="d-amount">Amount received ({currency})</label>
          <input className="input" id="d-amount" name="amount" inputMode="decimal" required placeholder="500000.00" maxLength={20} />
          {error("amount") ? <p className="field-error">{error("amount")}</p> : null}
        </div>
        <div>
          <label className="label" htmlFor="reference">Bank / MoE reference</label>
          <input className="input" id="reference" name="reference" required maxLength={80} placeholder="e.g. KCB-FT-2026-00123" />
          {error("reference") ? <p className="field-error">{error("reference")}</p> : null}
        </div>
      </div>
      <div>
        <label className="label" htmlFor="d-notes">Notes (optional)</label>
        <input className="input" id="d-notes" name="notes" maxLength={300} placeholder="e.g. Term 1 capitation, part payment" />
        {error("notes") ? <p className="field-error">{error("notes")}</p> : null}
      </div>

      <button className="btn btn-primary" type="submit" disabled={pending}>
        {pending ? "Saving…" : "Record disbursement"}
      </button>
    </form>
  );
}
