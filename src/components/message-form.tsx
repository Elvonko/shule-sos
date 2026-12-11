"use client";

import { useActionState, useState } from "react";
import type { FormState } from "@/lib/forms";
import { EMPTY_FORM_STATE } from "@/lib/forms";

type ClassOption = { id: string; name: string };
type StudentOption = {
  id: string;
  firstName: string;
  lastName: string;
  admissionNo: string;
  schoolClass: { name: string } | null;
};
export type TemplateOption = {
  id: string;
  name: string;
  language: string;
  category: string;
  bodyPreview: string;
  contentSid: string | null;
  labels: string[];
};

function parseParams(raw: string | null | undefined): string[] {
  try {
    const value: unknown = JSON.parse(raw ?? "[]");
    if (!Array.isArray(value)) return [];
    return value.filter((item): item is string => typeof item === "string");
  } catch {
    return [];
  }
}

export function MessageForm({
  action,
  classes,
  students,
  templates = [],
  initial,
  submitLabel = "Save draft",
}: {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  classes: ClassOption[];
  students: StudentOption[];
  templates?: TemplateOption[];
  initial?: {
    id: string;
    title: string;
    body: string;
    audience: string;
    schoolClassId: string | null;
    studentId: string | null;
    channels: string;
    whatsappTemplateId?: string | null;
    whatsappTemplateParams?: string | null;
  };
  submitLabel?: string;
}) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(
    action,
    EMPTY_FORM_STATE,
  );
  const [audience, setAudience] = useState(initial?.audience ?? "ALL");
  const initialChannels = (initial?.channels ?? "PORTAL").split(",");
  const [sendWhatsapp, setSendWhatsapp] = useState(initialChannels.includes("WHATSAPP"));
  const [templateId, setTemplateId] = useState(initial?.whatsappTemplateId ?? "");
  const [paramValues, setParamValues] = useState<string[]>(() => {
    const stored = parseParams(initial?.whatsappTemplateParams);
    return stored.length > 0 ? stored : [];
  });
  const error = (name: string) => state.fieldErrors?.[name]?.[0];

  const selectedTemplate = templates.find((template) => template.id === templateId);

  function selectTemplate(nextId: string) {
    setTemplateId(nextId);
    const template = templates.find((item) => item.id === nextId);
    const previous = parseParams(initial?.whatsappTemplateParams);
    setParamValues(
      template
        ? template.labels.map((_, index) =>
            nextId === initial?.whatsappTemplateId ? (previous[index] ?? "") : "",
          )
        : [],
    );
  }

  return (
    <form action={formAction} className="space-y-4" noValidate>
      {initial ? <input type="hidden" name="messageId" value={initial.id} /> : null}
      <input
        type="hidden"
        name="whatsappTemplateParams"
        value={JSON.stringify(selectedTemplate ? paramValues : [])}
      />

      {state.error ? (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {state.error}
        </div>
      ) : null}

      <div>
        <label className="label" htmlFor="title">Title</label>
        <input
          className="input"
          id="title"
          name="title"
          defaultValue={initial?.title}
          required
          maxLength={120}
          placeholder="e.g. Term 2 closing day"
        />
        {error("title") ? <p className="field-error">{error("title")}</p> : null}
      </div>

      <div>
        <label className="label" htmlFor="body">Message</label>
        <textarea
          className="input min-h-40"
          id="body"
          name="body"
          defaultValue={initial?.body}
          required
          maxLength={4000}
          placeholder="Write the announcement exactly as parents should read it…"
        />
        {error("body") ? <p className="field-error">{error("body")}</p> : null}
        <p className="hint">
          Plain text only. This is the portal copy. A WhatsApp template can carry different
          wording for outbound messages.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="audience">Audience</label>
          <select
            className="input"
            id="audience"
            name="audience"
            value={audience}
            onChange={(event) => setAudience(event.target.value)}
          >
            <option value="ALL">All parents</option>
            <option value="CLASS">One class</option>
            <option value="STUDENT">One learner&apos;s guardians</option>
          </select>
          {error("audience") ? <p className="field-error">{error("audience")}</p> : null}
        </div>

        {audience === "CLASS" ? (
          <div>
            <label className="label" htmlFor="schoolClassId">Class</label>
            <select
              className="input"
              id="schoolClassId"
              name="schoolClassId"
              defaultValue={initial?.schoolClassId ?? ""}
              required
            >
              <option value="" disabled>Select a class…</option>
              {classes.map((schoolClass) => (
                <option key={schoolClass.id} value={schoolClass.id}>
                  {schoolClass.name}
                </option>
              ))}
            </select>
            {error("schoolClassId") ? <p className="field-error">{error("schoolClassId")}</p> : null}
          </div>
        ) : null}

        {audience === "STUDENT" ? (
          <div>
            <label className="label" htmlFor="studentId">Learner</label>
            <select
              className="input"
              id="studentId"
              name="studentId"
              defaultValue={initial?.studentId ?? ""}
              required
            >
              <option value="" disabled>Select a learner…</option>
              {students.map((student) => (
                <option key={student.id} value={student.id}>
                  {student.lastName}, {student.firstName} ({student.admissionNo})
                  {student.schoolClass ? ` · ${student.schoolClass.name}` : ""}
                </option>
              ))}
            </select>
            {error("studentId") ? <p className="field-error">{error("studentId")}</p> : null}
          </div>
        ) : null}
      </div>

      <fieldset className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
        <legend className="px-1 text-sm font-semibold text-slate-900">Delivery channels</legend>
        <p className="text-xs text-slate-500">
          The parent portal is always included. SMS and WhatsApp copies are sent to guardians
          only after a second staff member approves this message. Guardians who opted out of a
          channel are skipped, but they still see the portal copy.
        </p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <label className="flex items-start gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2.5">
            <input
              className="mt-0.5 size-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
              type="checkbox"
              name="sendSms"
              value="1"
              defaultChecked={initialChannels.includes("SMS")}
            />
            <span>
              <span className="block text-sm font-medium text-slate-900">SMS</span>
              <span className="block text-xs text-slate-500">
                Short text to each guardian&apos;s phone.
              </span>
            </span>
          </label>
          <label className="flex items-start gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2.5">
            <input
              className="mt-0.5 size-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
              type="checkbox"
              name="sendWhatsapp"
              value="1"
              checked={sendWhatsapp}
              onChange={(event) => setSendWhatsapp(event.target.checked)}
            />
            <span>
              <span className="block text-sm font-medium text-slate-900">WhatsApp</span>
              <span className="block text-xs text-slate-500">
                Richer text for guardians on WhatsApp.
              </span>
            </span>
          </label>
        </div>

        <div
          className={[
            "mt-4 space-y-3 rounded-lg border p-3",
            sendWhatsapp ? "border-emerald-200 bg-white" : "border-slate-200 bg-slate-50/60",
          ].join(" ")}
        >
            <div>
              <label className="label" htmlFor="whatsappTemplateId">
                Approved WhatsApp template
              </label>
              {sendWhatsapp ? null : (
                <p className="mb-1 text-xs text-slate-500">
                  Tick WhatsApp above to attach an approved template to this announcement.
                </p>
              )}
              <select
                className="input"
                id="whatsappTemplateId"
                name="whatsappTemplateId"
                value={templateId}
                disabled={!sendWhatsapp}
                onChange={(event) => selectTemplate(event.target.value)}
              >
                <option value="">No template (service-window reply only)</option>
                {templates.map((template) => (
                  <option key={template.id} value={template.id}>
                    {template.name} · {template.language} · {template.category.toLowerCase()}
                  </option>
                ))}
              </select>
              <p className="hint">
                Business-initiated messages need a template approved in Meta or Twilio. Without
                one, WhatsApp free-form text only works while the guardian has an open 24-hour
                service window.
              </p>
              {error("whatsappTemplateId") ? (
                <p className="field-error">{error("whatsappTemplateId")}</p>
              ) : null}
            </div>

            {selectedTemplate ? (
              <div className="space-y-3">
                <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600 whitespace-pre-wrap">
                  {selectedTemplate.bodyPreview}
                </p>
                {selectedTemplate.labels.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    This template has no body variables.
                  </p>
                ) : (
                  selectedTemplate.labels.map((label, index) => (
                    <div key={`${selectedTemplate.id}:${index}`}>
                      <label className="label" htmlFor={`whatsappParam${index}`}>
                        {label || `Parameter {{${index + 1}}}`}
                      </label>
                      <input
                        className="input"
                        id={`whatsappParam${index}`}
                        value={paramValues[index] ?? ""}
                        maxLength={1024}
                        disabled={!sendWhatsapp}
                        onChange={(event) => {
                          const next = selectedTemplate.labels.map(
                            (_, position) => paramValues[position] ?? "",
                          );
                          next[index] = event.target.value;
                          setParamValues(next);
                        }}
                        required
                      />
                    </div>
                  ))
                )}
                {error("whatsappTemplateParams") ? (
                  <p className="field-error">{error("whatsappTemplateParams")}</p>
                ) : null}
              </div>
            ) : null}
          </div>

        <p className="mt-2 text-xs text-slate-500">
          Numbers come from each guardian record. Invalid numbers are skipped and shown on the
          message page. SMS is truncated to 480 characters.
        </p>
      </fieldset>

      <button className="btn btn-primary" type="submit" disabled={pending}>
        {pending ? "Saving…" : submitLabel}
      </button>
    </form>
  );
}
