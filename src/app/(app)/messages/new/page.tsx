import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireSession } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { listMessageAudiences, listWhatsAppTemplateOptions } from "@/lib/repositories/messages";
import { AccessDenied } from "@/components/access-denied";
import { MessageForm } from "@/components/message-form";
import { createMessageAction } from "../actions";

export const metadata: Metadata = { title: "New message" };

export default async function NewMessagePage() {
  const { tenant, session } = await requireSession();
  if (!can(session.role, "messages:write")) {
    return <AccessDenied permission="messages:write" />;
  }

  const { classes, students } = await listMessageAudiences(tenant.id);
  const templates = await listWhatsAppTemplateOptions(tenant.id);

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Link
        className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900"
        href="/messages"
      >
        <ArrowLeft className="size-4" aria-hidden /> Back to messages
      </Link>

      <div>
        <h1 className="text-2xl font-semibold tracking-tight">New message</h1>
        <p className="mt-1 text-sm text-slate-600">
          Draft the announcement, then submit it. Another staff member must approve it before
          parents can read it.
        </p>
      </div>

      <div className="card card-pad">
        <MessageForm
          action={createMessageAction}
          classes={classes}
          students={students}
          templates={templates}
          submitLabel="Save draft"
        />
      </div>
    </div>
  );
}
