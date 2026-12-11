import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Eye, MessageSquareText, ShieldCheck, TriangleAlert } from "lucide-react";
import { requireSession } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { formatDateTime, statusStyle, titleCase } from "@/lib/format";
import { channelLabel, maskPhone, parseChannels, parseTemplateValues } from "@/lib/messaging";
import { summarizeStatuses } from "@/lib/repositories/message-deliveries";
import {
  getMessage,
  listMessageAudiences,
  listWhatsAppTemplateOptions,
} from "@/lib/repositories/messages";
import { AccessDenied } from "@/components/access-denied";
import { MessageDeliveryRetry } from "@/components/message-delivery-retry";
import { MessageForm } from "@/components/message-form";
import { ModerationForms, SubmitMessageForm } from "@/components/message-moderation";
import { updateMessageAction } from "../actions";

export const metadata: Metadata = { title: "Message" };

function audienceLabel(message: {
  audience: string;
  schoolClass: { name: string } | null;
  student: { firstName: string; lastName: string; admissionNo: string } | null;
}) {
  if (message.audience === "CLASS") return `Class · ${message.schoolClass?.name ?? "—"}`;
  if (message.audience === "STUDENT") {
    return message.student
      ? `Learner · ${message.student.firstName} ${message.student.lastName} (${message.student.admissionNo})`
      : "One learner";
  }
  return "All parents";
}

export default async function MessageDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string }>;
}) {
  const { tenant, session } = await requireSession();
  if (!can(session.role, "messages:read")) {
    return <AccessDenied permission="messages:read" />;
  }

  const { id } = await params;
  const message = await getMessage(tenant.id, id);
  if (!message) notFound();

  const isAuthor = message.author.id === session.user.id;
  const editable = isAuthor && (message.status === "DRAFT" || message.status === "REJECTED");
  const canModerate = can(session.role, "messages:approve");
  const { saved } = await searchParams;
  const channels = parseChannels(message.channels);
  const delivery = summarizeStatuses(message.deliveries);
  const failedCopies = message.deliveries.filter((row) => row.status === "FAILED");

  const { classes, students, templates } = editable
    ? {
        ...(await listMessageAudiences(tenant.id)),
        templates: await listWhatsAppTemplateOptions(tenant.id),
      }
    : { classes: [], students: [], templates: [] };

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <Link
        className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900"
        href="/messages"
      >
        <ArrowLeft className="size-4" aria-hidden /> Back to messages
      </Link>

      {saved ? (
        <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          Draft saved.
        </div>
      ) : null}

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{message.title}</h1>
          <p className="mt-1 text-sm text-slate-600">
            {audienceLabel(message)} · drafted by {message.author.firstName}{" "}
            {message.author.lastName} on {formatDateTime(message.createdAt, tenant.timezone)}
          </p>
          <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
            {channels.map((channel) => (
              <span key={channel} className="badge bg-slate-100 text-slate-600">
                {channelLabel(channel)}
              </span>
            ))}
          </p>
        </div>
        <span className={["badge", statusStyle(message.status)].join(" ")}>
          {titleCase(message.status)}
        </span>
      </div>

      {message.status === "REJECTED" && message.rejectionReason ? (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
          <strong className="font-semibold">Returned by reviewer:</strong> {message.rejectionReason}
        </div>
      ) : null}

      {message.status === "APPROVED" ? (
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="card card-pad">
            <p className="text-xs text-slate-500">Approved by</p>
            <p className="mt-1 text-sm font-medium">
              {message.approver ? `${message.approver.firstName} ${message.approver.lastName}` : "—"}
            </p>
          </div>
          <div className="card card-pad">
            <p className="text-xs text-slate-500">Approved at</p>
            <p className="mt-1 text-sm font-medium">
              {formatDateTime(message.approvedAt, tenant.timezone)}
            </p>
          </div>
          <div className="card card-pad">
            <p className="text-xs text-slate-500">Parents who opened it</p>
            <p className="mt-1 inline-flex items-center gap-1.5 text-sm font-medium">
              <Eye className="size-4 text-slate-400" aria-hidden />
              {message._count.reads}
            </p>
          </div>
        </div>
      ) : null}

      {message.status === "APPROVED" && channels.some((channel) => channel !== "PORTAL") ? (
        <section className="card card-pad space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-sm font-semibold">
                <MessageSquareText className="size-4 text-slate-400" aria-hidden />
                SMS &amp; WhatsApp copies
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                {message.sentAt
                  ? `Dispatch started ${formatDateTime(message.sentAt, tenant.timezone)}.`
                  : "Dispatch has not started yet."}{" "}
                Portal delivery is separate and already live.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5 text-xs">
              <span className="badge bg-sky-50 text-sky-700">{delivery.sent} sent</span>
              <span className="badge bg-emerald-50 text-emerald-700">
                {delivery.delivered} delivered
              </span>
              <span className="badge bg-red-50 text-red-700">{delivery.failed} failed</span>
              <span className="badge bg-amber-50 text-amber-700">{delivery.pending} pending</span>
              <span className="badge bg-slate-100 text-slate-600">{delivery.skipped} skipped</span>
            </div>
          </div>

          {delivery.truncated ? (
            <p className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
              This audience is larger than the 500-recipient delivery cap. Narrow the audience
              or use the portal for the rest.
            </p>
          ) : null}

          {message.deliveries.length === 0 ? (
            <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">
              No copies were created. Check that the audience has guardians with phone numbers.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead>
                  <tr>
                    <th className="th">Guardian</th>
                    <th className="th">Channel</th>
                    <th className="th">Phone</th>
                    <th className="th">Status</th>
                    <th className="th">Detail</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {message.deliveries.map((row) => (
                    <tr key={row.id}>
                      <td className="td">
                        {row.guardian.firstName} {row.guardian.lastName}
                      </td>
                      <td className="td">{channelLabel(row.channel)}</td>
                      <td className="td font-mono text-xs">{maskPhone(row.phone)}</td>
                      <td className="td">
                        <span className={["badge", statusStyle(row.status)].join(" ")}>
                          {titleCase(row.status)}
                        </span>
                      </td>
                      <td className="td text-xs text-slate-500">
                        {row.status === "FAILED" && row.error
                          ? row.error
                          : row.status === "DELIVERED" && row.deliveredAt
                            ? formatDateTime(row.deliveredAt, tenant.timezone)
                            : row.status === "SENT" && row.sentAt
                              ? formatDateTime(row.sentAt, tenant.timezone)
                              : row.status === "SKIPPED" && row.error
                                ? row.error
                                : row.provider ?? "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {failedCopies.length > 0 && canModerate ? (
            <div className="border-t border-slate-200 pt-3">
              <MessageDeliveryRetry messageId={message.id} />
            </div>
          ) : null}
        </section>
      ) : null}

      <section className="card card-pad">
        <h2 className="text-sm font-semibold">Message</h2>
        <div className="mt-3 border-t border-slate-200 pt-3 text-sm leading-relaxed whitespace-pre-wrap text-slate-800">
          {message.body}
        </div>
      </section>

      {message.whatsappTemplateName ? (
        <section className="card card-pad space-y-2">
          <h2 className="text-sm font-semibold">WhatsApp template</h2>
          <p className="text-xs text-slate-500">
            Business-initiated copies use this approved template instead of the portal wording.
          </p>
          <p className="flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
            <span className="badge bg-emerald-50 text-emerald-700">
              {message.whatsappTemplateName}
            </span>
            <span className="badge bg-slate-100 text-slate-600">
              {message.whatsappTemplateLanguage ?? "—"}
            </span>
            {message.whatsappTemplateContentSid ? (
              <span className="badge bg-slate-100 text-slate-600">
                ContentSid {message.whatsappTemplateContentSid}
              </span>
            ) : null}
          </p>
          {message.whatsappTemplate?.bodyPreview ? (
            <p className="whitespace-pre-wrap rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
              {message.whatsappTemplate.bodyPreview}
            </p>
          ) : null}
          {parseTemplateValues(message.whatsappTemplateParams).length > 0 ? (
            <ul className="space-y-1 text-xs text-slate-600">
              {parseTemplateValues(message.whatsappTemplateParams).map((value, index) => (
                <li key={index}>
                  <span className="font-medium text-slate-500">{`{{${index + 1}}}`}</span>{" "}
                  {value}
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      ) : null}

      {editable ? (
        <section className="card card-pad space-y-5">
          <div>
            <h2 className="text-sm font-semibold">Edit draft</h2>
            <p className="mt-1 text-xs text-slate-500">
              {message.status === "REJECTED"
                ? "Address the reviewer's note, save, then submit again."
                : "Saving keeps it as a draft until you submit it."}
            </p>
          </div>
          <MessageForm
            action={updateMessageAction}
            classes={classes}
            students={students}
            templates={templates}
            initial={{
              id: message.id,
              title: message.title,
              body: message.body,
              audience: message.audience,
              schoolClassId: message.schoolClass?.id ?? null,
              studentId: message.student?.id ?? null,
              channels: message.channels,
              whatsappTemplateId: message.whatsappTemplateId,
              whatsappTemplateParams: message.whatsappTemplateParams,
            }}
            submitLabel="Save changes"
          />
          <div className="border-t border-slate-200 pt-4">
            <SubmitMessageForm messageId={message.id} />
          </div>
        </section>
      ) : null}

      {message.status === "PENDING" ? (
        <section className="card card-pad">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <ShieldCheck className="size-4 text-slate-400" aria-hidden /> Approval
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Submitted {formatDateTime(message.submittedAt, tenant.timezone)}. Maker-checker is
            enforced: the author can never approve their own message.
          </p>

          <div className="mt-4">
            {canModerate && !isAuthor ? (
              <ModerationForms messageId={message.id} />
            ) : isAuthor ? (
              <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">
                Waiting for another staff member with approval rights.
              </p>
            ) : (
              <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">
                Waiting for an administrator to review this message.
              </p>
            )}
          </div>
        </section>
      ) : null}
    </div>
  );
}
