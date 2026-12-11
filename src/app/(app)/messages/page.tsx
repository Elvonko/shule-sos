import type { Metadata } from "next";
import Link from "next/link";
import { Megaphone, Plus } from "lucide-react";
import { requireSession } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { formatDateTime, statusStyle, titleCase } from "@/lib/format";
import { channelLabel, parseChannels } from "@/lib/messaging";
import { listMessages } from "@/lib/repositories/messages";
import { AccessDenied } from "@/components/access-denied";

export const metadata: Metadata = { title: "Messages" };

const FILTERS = ["PENDING", "DRAFT", "APPROVED", "REJECTED"] as const;
type Filter = (typeof FILTERS)[number];

function isFilter(value: string | undefined): value is Filter {
  return !!value && (FILTERS as readonly string[]).includes(value);
}

export default async function MessagesPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const { tenant, session } = await requireSession();
  if (!can(session.role, "messages:read")) {
    return <AccessDenied permission="messages:read" />;
  }

  const params = await searchParams;
  const status = isFilter(params.status) ? params.status : undefined;
  const messages = await listMessages(tenant.id, status);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Messages</h1>
          <p className="mt-1 text-sm text-slate-600">
            Announcements for parents. Nothing reaches the portal until a second staff member
            approves it.
          </p>
        </div>
        {can(session.role, "messages:write") ? (
          <div className="flex flex-wrap gap-2">
            {can(session.role, "messages:approve") ? (
              <Link className="btn btn-secondary" href="/messages/templates">
                WhatsApp templates
              </Link>
            ) : null}
            <Link className="btn btn-primary" href="/messages/new">
              <Plus className="size-4" aria-hidden /> New message
            </Link>
          </div>
        ) : null}
      </div>

      <div className="flex flex-wrap gap-2">
        <Link
          className={[
            "badge border px-3 py-1.5",
            !status
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
          ].join(" ")}
          href="/messages"
        >
          All
        </Link>
        {FILTERS.map((filter) => (
          <Link
            key={filter}
            className={[
              "badge border px-3 py-1.5",
              status === filter
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
            ].join(" ")}
            href={`/messages?status=${filter}`}
          >
            {titleCase(filter)}
          </Link>
        ))}
      </div>

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200">
            <thead className="bg-slate-50">
              <tr>
                <th className="th">Message</th>
                <th className="th">Audience</th>
                <th className="th">Status</th>
                <th className="th">Author</th>
                <th className="th">Created</th>
                <th className="th text-right">Reads</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {messages.length === 0 ? (
                <tr>
                  <td className="px-4 py-12 text-center text-sm text-slate-500" colSpan={6}>
                    <Megaphone className="mx-auto mb-2 size-6 text-slate-300" aria-hidden />
                    No messages{status ? ` with status ${status.toLowerCase()}` : ""} yet.
                  </td>
                </tr>
              ) : (
                messages.map((message) => (
                  <tr key={message.id} className="hover:bg-slate-50">
                    <td className="td">
                      <Link
                        className="font-medium text-slate-900 hover:text-emerald-800 hover:underline"
                        href={`/messages/${message.id}`}
                      >
                        {message.title}
                      </Link>
                      <p className="mt-0.5 line-clamp-1 text-xs text-slate-500">
                        {message.body}
                      </p>
                    </td>
                    <td className="td text-sm">
                      {message.audience === "CLASS"
                        ? `Class · ${message.schoolClass?.name ?? "—"}`
                        : message.audience === "STUDENT"
                          ? `Learner · ${message.student ? `${message.student.firstName} ${message.student.lastName}` : "—"}`
                          : "All parents"}
                      <p className="mt-0.5 text-[11px] text-slate-400">
                        {parseChannels(message.channels).map(channelLabel).join(" · ")}
                      </p>
                    </td>
                    <td className="td">
                      <span className={["badge", statusStyle(message.status)].join(" ")}>
                        {titleCase(message.status)}
                      </span>
                    </td>
                    <td className="td text-sm text-slate-600">
                      {message.author.firstName} {message.author.lastName}
                    </td>
                    <td className="td text-sm text-slate-500">
                      {formatDateTime(message.createdAt, tenant.timezone)}
                    </td>
                    <td className="td text-right font-mono text-sm">{message._count.reads}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
