import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, MessageSquareText } from "lucide-react";
import { requireSession } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { formatDateTime } from "@/lib/format";
import { parseTemplateValues } from "@/lib/messaging";
import { listWhatsAppTemplates } from "@/lib/repositories/messages";
import { AccessDenied } from "@/components/access-denied";
import { WhatsAppTemplateForm } from "@/components/whatsapp-template-form";
import {
  createWhatsAppTemplateAction,
  toggleWhatsAppTemplateFormAction,
} from "./actions";

export const metadata: Metadata = { title: "WhatsApp templates" };

export default async function WhatsAppTemplatesPage() {
  const { tenant, session } = await requireSession();
  if (!can(session.role, "messages:approve")) {
    return <AccessDenied permission="messages:approve" />;
  }

  const templates = await listWhatsAppTemplates(tenant.id);

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <Link
        className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900"
        href="/messages"
      >
        <ArrowLeft className="size-4" aria-hidden /> Back to messages
      </Link>

      <div>
        <h1 className="text-2xl font-semibold tracking-tight">WhatsApp templates</h1>
        <p className="mt-1 text-sm text-slate-600">
          Register templates that Meta or Twilio has already approved. Business-initiated
          announcements can then be sent outside the 24-hour service window. This app never
          submits templates for approval.
        </p>
      </div>

      <section className="card overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <MessageSquareText className="size-4 text-slate-400" aria-hidden /> Registered
            templates
          </h2>
        </div>
        {templates.length === 0 ? (
          <p className="px-5 py-8 text-sm text-slate-500">
            No templates yet. Register one below after it is approved in the provider console.
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {templates.map((template) => {
              const labels = parseTemplateValues(template.parameterLabels);
              return (
                <article key={template.id} className="flex flex-wrap items-start justify-between gap-3 px-5 py-4">
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-medium text-slate-900">{template.name}</span>
                      <span className="badge bg-slate-100 text-slate-600">{template.language}</span>
                      <span className="badge bg-sky-50 text-sky-700">{template.category}</span>
                      <span
                        className={[
                          "badge",
                          template.isActive
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-amber-50 text-amber-700",
                        ].join(" ")}
                      >
                        {template.isActive ? "Active" : "Paused"}
                      </span>
                    </p>
                    <p className="mt-1 whitespace-pre-wrap text-xs text-slate-600">
                      {template.bodyPreview}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {labels.length === 0
                        ? "No body parameters"
                        : `${labels.length} parameter${labels.length === 1 ? "" : "s"}: ${labels.join(" · ")}`}
                      {template.contentSid ? ` · ContentSid ${template.contentSid}` : ""}
                      {" · "}
                      {template._count.messages} message
                      {template._count.messages === 1 ? "" : "s"}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-400">
                      Updated {formatDateTime(template.updatedAt, tenant.timezone)}
                    </p>
                  </div>
                  <form action={toggleWhatsAppTemplateFormAction}>
                    <input type="hidden" name="templateId" value={template.id} />
                    <input type="hidden" name="isActive" value={template.isActive ? "0" : "1"} />
                    <button className="btn btn-secondary" type="submit">
                      {template.isActive ? "Pause" : "Activate"}
                    </button>
                  </form>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section className="card card-pad">
        <h2 className="text-sm font-semibold">Register an approved template</h2>
        <p className="mt-1 text-xs text-slate-500">
          Copy the name, language and body exactly as approved. For Twilio, add the ContentSid;
          Meta sends by name and language.
        </p>
        <div className="mt-4">
          <WhatsAppTemplateForm action={createWhatsAppTemplateAction} />
        </div>
      </section>
    </div>
  );
}
