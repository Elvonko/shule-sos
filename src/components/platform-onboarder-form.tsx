"use client";

import { useActionState } from "react";
import type { FormState } from "@/lib/forms";
import { EMPTY_FORM_STATE } from "@/lib/forms";
import { createOnboarderAction } from "@/app/(app)/platform/actions";

export function PlatformOnboarderForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(
    createOnboarderAction,
    EMPTY_FORM_STATE,
  );
  const error = (name: string) => state.fieldErrors?.[name]?.[0];

  return (
    <form action={action} className="card card-pad space-y-4" noValidate>
      <div>
        <h2 className="text-sm font-semibold">Add marketer / onboarder</h2>
        <p className="mt-1 text-sm text-slate-500">Assign a unique referral code and default commission.</p>
      </div>
      {state.error ? <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{state.error}</p> : null}
      {state.saved ? <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">Onboarder created.</p> : null}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label className="label" htmlFor="onboarder-name">Name</label>
          <input className="input" id="onboarder-name" name="name" maxLength={120} required />
          {error("name") ? <p className="field-error">{error("name")}</p> : null}
        </div>
        <div>
          <label className="label" htmlFor="onboarder-email">Email</label>
          <input className="input" id="onboarder-email" name="email" type="email" maxLength={254} required />
          {error("email") ? <p className="field-error">{error("email")}</p> : null}
        </div>
        <div>
          <label className="label" htmlFor="onboarder-phone">Phone <span className="font-normal text-slate-400">(optional)</span></label>
          <input className="input" id="onboarder-phone" name="phone" maxLength={20} />
        </div>
        <div>
          <label className="label" htmlFor="onboarder-commission">Default commission</label>
          <input className="input" id="onboarder-commission" name="defaultCommission" placeholder="5000.00" required />
        </div>
        <div>
          <label className="label" htmlFor="onboarder-currency">Currency</label>
          <input className="input" id="onboarder-currency" name="currency" defaultValue="KES" maxLength={3} required />
        </div>
      </div>
      <button className="btn btn-primary" type="submit" disabled={pending}>
        {pending ? "Adding…" : "Add onboarder"}
      </button>
    </form>
  );
}
