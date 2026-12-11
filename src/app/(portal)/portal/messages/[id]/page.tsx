import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CalendarDays, UserRound } from "lucide-react";
import { requireSession } from "@/lib/auth";
import { formatDateTime } from "@/lib/format";
import {
  getPortalGuardian,
  getPortalMessage,
} from "@/lib/repositories/portal";
import { MessageReadMarker } from "./message-read-marker";

export const metadata: Metadata = { title: "Message" };

export default async function PortalMessagePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { tenant, session } = await requireSession();
  const guardian = await getPortalGuardian(tenant.id, session.user.id);
  if (!guardian) notFound();

  const { id } = await params;
  // getPortalMessage only returns messages addressed to this guardian's children.
  const message = await getPortalMessage(tenant.id, guardian.id, session.user.id, id);
  if (!message) notFound();

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <MessageReadMarker messageId={message.id} read={message.read} />

      <Link className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900" href="/portal/messages">
        <ArrowLeft className="size-4" aria-hidden /> Back to messages
      </Link>

      <article className="card card-pad">
        <h1 className="text-2xl font-semibold tracking-tight">{message.title}</h1>
        <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
          <span className="inline-flex items-center gap-1">
            <UserRound className="size-3.5" aria-hidden />
            {message.author.firstName} {message.author.lastName}
          </span>
          <span className="inline-flex items-center gap-1">
            <CalendarDays className="size-3.5" aria-hidden />
            {formatDateTime(message.approvedAt ?? message.createdAt, tenant.timezone)}
          </span>
        </p>

        <div className="mt-5 border-t border-slate-200 pt-5 text-sm leading-relaxed whitespace-pre-wrap text-slate-800">
          {message.body}
        </div>
      </article>

      <p className="text-xs text-slate-400">
        This message was approved for your family. Replies are not enabled in the portal yet;
        contact the school office directly.
      </p>
    </div>
  );
}
