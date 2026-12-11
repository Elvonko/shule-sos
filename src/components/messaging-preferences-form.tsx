"use client";

import { useActionState } from "react";

type PreferencesState = {
  error?: string;
  fieldErrors?: Record<string, string[]>;
  saved?: boolean;
};

export function MessagingPreferencesForm({
  action,
  guardianId,
  smsOptOut,
  whatsappOptOut,
  updatedAt,
  scope,
}: {
  action: (state: PreferencesState, formData: FormData) => Promise<PreferencesState>;
  guardianId?: string;
  smsOptOut: boolean;
  whatsappOptOut: boolean;
  updatedAt?: string | null;
  scope: "staff" | "portal";
}) {
  const [state, formAction, pending] = useActionState<PreferencesState, FormData>(
    action,
    {},
  );

  return (
    <form action={formAction} className="space-y-3">
      {guardianId ? <input type="hidden" name="guardianId" value={guardianId} /> : null}

      {state.error ? (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {state.error}
        </div>
      ) : null}
      {state.saved ? (
        <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          Preferences saved.
        </div>
      ) : null}

      <div className="space-y-2">
        <label className="flex items-start gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2.5">
          <input
            className="mt-0.5 size-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
            type="checkbox"
            name="smsOptOut"
            value="1"
            defaultChecked={smsOptOut}
          />
          <span>
            <span className="block text-sm font-medium text-slate-900">Stop SMS copies</span>
            <span className="block text-xs text-slate-500">
              No SMS will be sent to this guardian. The parent portal is not affected.
            </span>
          </span>
        </label>
        <label className="flex items-start gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2.5">
          <input
            className="mt-0.5 size-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
            type="checkbox"
            name="whatsappOptOut"
            value="1"
            defaultChecked={whatsappOptOut}
          />
          <span>
            <span className="block text-sm font-medium text-slate-900">Stop WhatsApp copies</span>
            <span className="block text-xs text-slate-500">
              No WhatsApp message will be sent to this guardian. The parent portal is not affected.
            </span>
          </span>
        </label>
      </div>

      <p className="text-xs text-slate-500">
        {updatedAt
          ? `Last changed ${updatedAt}. `
          : ""}
        {scope === "portal"
          ? "You can change this at any time. The school still posts announcements in your portal."
          : "Changes apply to future sends only. Existing delivery attempts are unchanged."}
      </p>

      <button className="btn btn-secondary" type="submit" disabled={pending}>
        {pending ? "Saving…" : "Save preferences"}
      </button>
    </form>
  );
}
