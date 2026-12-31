"use client";

import { useActionState } from "react";
import type { FormState } from "@/lib/forms";
import { EMPTY_FORM_STATE } from "@/lib/forms";
import { saveSchoolMpesaAction } from "@/app/(app)/settings/actions";

export function SchoolMpesaSettingsForm({
  enabled,
  shortCode,
  hasCredentials,
}: {
  enabled: boolean;
  shortCode: string;
  hasCredentials: boolean;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    saveSchoolMpesaAction,
    EMPTY_FORM_STATE,
  );
  const error = (name: string) => state.fieldErrors?.[name]?.[0];

  return (
    <form action={action} className="card card-pad space-y-5" noValidate>
      <div>
        <h2 className="text-sm font-semibold">M-Pesa PayBill</h2>
        <p className="mt-1 text-sm text-slate-600">
          Configure this school's PayBill or BuyGoods number and Daraja credentials.
        </p>
      </div>
      {state.error ? <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{state.error}</p> : null}
      {state.saved ? <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">M-Pesa settings saved.</p> : null}

      <label className="flex items-center gap-3 text-sm">
        <input type="checkbox" name="enabled" value="1" defaultChecked={enabled} />
        Enable M-Pesa for this school
      </label>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="mpesa-short-code">PayBill / BuyGoods number</label>
          <input
            className="input font-mono"
            id="mpesa-short-code"
            name="shortCode"
            inputMode="numeric"
            maxLength={7}
            defaultValue={shortCode}
            required
            placeholder="174379"
          />
          {error("shortCode") ? <p className="field-error">{error("shortCode")}</p> : null}
        </div>
        <div>
          <label className="label" htmlFor="mpesa-consumer-key">Daraja consumer key</label>
          <input
            className="input"
            id="mpesa-consumer-key"
            name="consumerKey"
            type="password"
            placeholder={hasCredentials ? "Leave blank to keep existing" : "Enter consumer key"}
            autoComplete="off"
          />
        </div>
        <div>
          <label className="label" htmlFor="mpesa-consumer-secret">Daraja consumer secret</label>
          <input
            className="input"
            id="mpesa-consumer-secret"
            name="consumerSecret"
            type="password"
            placeholder={hasCredentials ? "Leave blank to keep existing" : "Enter consumer secret"}
            autoComplete="off"
          />
        </div>
        <div>
          <label className="label" htmlFor="mpesa-passkey">Lipa Na M-Pesa passkey</label>
          <input
            className="input"
            id="mpesa-passkey"
            name="passkey"
            type="password"
            placeholder={hasCredentials ? "Leave blank to keep existing" : "Enter passkey"}
            autoComplete="off"
          />
          {error("passkey") ? <p className="field-error">{error("passkey")}</p> : null}
        </div>
      </div>

      <button className="btn btn-primary" type="submit" disabled={pending}>
        {pending ? "Saving…" : "Save M-Pesa settings"}
      </button>
    </form>
  );
}
