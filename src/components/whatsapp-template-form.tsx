"use client";

import { useActionState } from "react";
import type { FormState } from "@/lib/forms";
import { EMPTY_FORM_STATE } from "@/lib/forms";

export function WhatsAppTemplateForm({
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
    <form action={formAction} className="space-y-3" noValidate>
      {state.error ? (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {state.error}
        </div>
      ) : null}
      {state.saved ? (
        <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          Template saved.
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="templateName">Template name</label>
          <input
            className="input"
            id="templateName"
            name="name"
            required
            maxLength={120}
            placeholder="e.g. term_closing_update"
          />
          {error("name") ? <p className="field-error">{error("name")}</p> : null}
        </div>
        <div>
          <label className="label" htmlFor="templateLanguage">Language</label>
          <input
            className="input"
            id="templateLanguage"
            name="language"
            required
            maxLength={15}
            defaultValue="en_US"
            placeholder="en_US"
          />
          {error("language") ? <p className="field-error">{error("language")}</p> : null}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="templateCategory">Category</label>
          <select className="input" id="templateCategory" name="category" defaultValue="UTILITY">
            <option value="UTILITY">Utility</option>
            <option value="MARKETING">Marketing</option>
            <option value="AUTHENTICATION">Authentication</option>
          </select>
          {error("category") ? <p className="field-error">{error("category")}</p> : null}
        </div>
        <div>
          <label className="label" htmlFor="templateContentSid">Twilio ContentSid (optional)</label>
          <input
            className="input"
            id="templateContentSid"
            name="contentSid"
            maxLength={80}
            placeholder="HX…"
          />
          {error("contentSid") ? <p className="field-error">{error("contentSid")}</p> : null}
        </div>
      </div>

      <div>
        <label className="label" htmlFor="templateBody">Approved body preview</label>
        <textarea
          className="input min-h-24"
          id="templateBody"
          name="bodyPreview"
          required
          maxLength={1024}
          placeholder="{{1}}: Term {{2}} closes on {{3}}."
        />
        <p className="hint">Paste the approved body so staff can recognise the template.</p>
        {error("bodyPreview") ? <p className="field-error">{error("bodyPreview")}</p> : null}
      </div>

      <div>
        <label className="label" htmlFor="templateLabels">Body parameters, one per line</label>
        <textarea
          className="input min-h-20"
          id="templateLabels"
          name="parameterLabels"
          maxLength={1000}
          placeholder={"School name\nTerm\nClosing date"}
        />
        <p className="hint">
          The order must match the approved template. Leave blank when the template has no
          variables.
        </p>
        {error("parameterLabels") ? <p className="field-error">{error("parameterLabels")}</p> : null}
      </div>

      <button className="btn btn-primary" type="submit" disabled={pending}>
        {pending ? "Saving…" : "Register template"}
      </button>
    </form>
  );
}
