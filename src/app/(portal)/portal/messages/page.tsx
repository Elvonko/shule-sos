import type { Metadata } from "next";
import Link from "next/link";
import { Megaphone } from "lucide-react";
import { requireSession } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import {
  getPortalGuardian,
  listPortalMessages,
} from "@/lib/repositories/portal";

export const metadata: Metadata = { title: "Messages" };

export default async function PortalMessagesPage() {
  const { tenant, session } = await requireSession();
  const guardian = await getPortalGuardian(tenant.id, session.user.id);
  if (!guardian) return null;

  const messages = await listPortalMessages(tenant.id, guardian.id, session.user.id, 100);

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Messages</h1>
        <p className="mt-1 text-sm text-slate-600">
          Announcements approved by the school and shared with your family.
        </p>
      </div>

      {messages.length === 0 ? (
        <p className="card card-pad text-sm text-slate-500">
          No messages yet. Announcements appear here once the school publishes them.
        </p>
      ) : (
        <ul className="card divide-y divide-slate-100 overflow-hidden">
          {messages.map((message) => (
            <li key={message.id}>
              <Link
                className="flex items-start gap-3 px-5 py-4 hover:bg-slate-50"
                href={`/portal/messages/${message.id}`}
              >
                <span
                  className={[
                    "mt-1.5 size-2 shrink-0 rounded-full",
                    message.read ? "bg-slate-300" : "bg-amber-500",
                  ].join(" ")}
                  aria-hidden
                />
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-slate-900">{message.title}</span>
                    {!message.read ? (
                      <span className="badge bg-amber-50 text-amber-700">New</span>
                    ) : null}
                  </span>
                  <span className="mt-1 block text-sm text-slate-600">{message.preview}</span>
                  <span className="mt-1 block text-xs text-slate-400">
                    {message.author.firstName} {message.author.lastName} ·{" "}
                    {formatDate(message.approvedAt ?? message.createdAt, tenant.timezone)}
                  </span>
                </span>
                <Megaphone className="mt-1 size-4 shrink-0 text-slate-300" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
