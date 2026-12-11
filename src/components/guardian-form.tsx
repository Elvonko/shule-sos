"use client";

import { useActionState } from "react";
import type { FormState } from "@/lib/forms";
import { EMPTY_FORM_STATE } from "@/lib/forms";

type Props = {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
};

export function GuardianForm({ action }: Props) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(action, EMPTY_FORM_STATE);
  const error = (name: string) => state.fieldErrors?.[name]?.[0];

  return (
    <form action={formAction} className="space-y-6" noValidate>
      {state.error ? (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {state.error}
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="firstName">First name</label>
          <input className="input" id="firstName" name="firstName" required maxLength={80} />
          {error("firstName") ? <p className="field-error">{error("firstName")}</p> : null}
        </div>
        <div>
          <label className="label" htmlFor="lastName">Last name</label>
          <input className="input" id="lastName" name="lastName" required maxLength={80} />
          {error("lastName") ? <p className="field-error">{error("lastName")}</p> : null}
        </div>
        <div>
          <label className="label" htmlFor="phone">Phone number</label>
          <input className="input" id="phone" name="phone" required maxLength={20} placeholder="+2547..." autoComplete="tel" />
          <p className="hint">Used as the guardian's unique contact within this school.</p>
          {error("phone") ? <p className="field-error">{error("phone")}</p> : null}
        </div>
        <div>
          <label className="label" htmlFor="email">Email <span className="font-normal text-slate-400">(optional)</span></label>
          <input className="input" id="email" name="email" type="email" maxLength={254} autoComplete="email" />
          {error("email") ? <p className="field-error">{error("email")}</p> : null}
        </div>
        <div>
          <label className="label" htmlFor="nationalId">National ID <span className="font-normal text-slate-400">(optional)</span></label>
          <input className="input" id="nationalId" name="nationalId" maxLength={20} />
          {error("nationalId") ? <p className="field-error">{error("nationalId")}</p> : null}
        </div>
        <div>
          <label className="label" htmlFor="occupation">Occupation <span className="font-normal text-slate-400">(optional)</span></label>
          <input className="input" id="occupation" name="occupation" maxLength={80} />
          {error("occupation") ? <p className="field-error">{error("occupation")}</p> : null}
        </div>
        <div className="sm:col-span-2">
          <label className="label" htmlFor="address">Address <span className="font-normal text-slate-400">(optional)</span></label>
          <input className="input" id="address" name="address" maxLength={200} autoComplete="street-address" />
          {error("address") ? <p className="field-error">{error("address")}</p> : null}
        </div>
      </div>

      <div className="flex items-center gap-3 border-t border-slate-200 pt-6">
        <button className="btn btn-primary" type="submit" disabled={pending}>
          {pending ? "Saving…" : "Create guardian"}
        </button>
        <a className="btn btn-secondary" href="/guardians">Cancel</a>
      </div>
    </form>
  );
}
