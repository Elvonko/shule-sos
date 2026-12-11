import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, CalendarClock, Megaphone, Wallet } from "lucide-react";
import { requireSession } from "@/lib/auth";
import {
  ATTENDANCE_LABELS,
  ATTENDANCE_STYLES,
  isAttendanceStatus,
} from "@/lib/attendance";
import { todayKey } from "@/lib/dates";
import { formatDate } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import {
  getPortalAttendanceForDate,
  getPortalGuardian,
  listPortalChildren,
  listPortalMessages,
} from "@/lib/repositories/portal";

export const metadata: Metadata = { title: "Parent portal" };

function TodayBadge({ status }: { status?: string }) {
  if (!status || !isAttendanceStatus(status)) {
    return <span className="badge bg-slate-100 text-slate-600">Not marked yet</span>;
  }
  return (
    <span className={["badge", ATTENDANCE_STYLES[status]].join(" ")}>
      {ATTENDANCE_LABELS[status]}
    </span>
  );
}

export default async function PortalHomePage() {
  const { tenant, session } = await requireSession();
  const guardian = await getPortalGuardian(tenant.id, session.user.id);
  if (!guardian) return null;

  const [children, messages, todayAttendance] = await Promise.all([
    listPortalChildren(tenant.id, guardian.id),
    listPortalMessages(tenant.id, guardian.id, session.user.id, 4),
    getPortalAttendanceForDate(tenant.id, guardian.id, todayKey(tenant.timezone)),
  ]);

  const totalBalance = children.reduce((sum, child) => sum + child.balanceCents, 0);
  const unread = messages.filter((message) => !message.read).length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          Karibu, {guardian.firstName}
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Your learners at {tenant.name}, their fee position and school messages.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="card card-pad">
          <p className="text-sm font-medium text-slate-500">Learners</p>
          <p className="mt-2 text-3xl font-semibold tracking-tight">{children.length}</p>
          <p className="mt-1 text-xs text-slate-500">linked to your account</p>
        </div>
        <div className="card card-pad">
          <p className="text-sm font-medium text-slate-500">Fee balance</p>
          <p className="mt-2 text-3xl font-semibold tracking-tight">
            {formatMoney(totalBalance, tenant.currency)}
          </p>
          <p className="mt-1 text-xs text-slate-500">across all learners</p>
        </div>
        <div className="card card-pad">
          <p className="text-sm font-medium text-slate-500">Unread messages</p>
          <p className="mt-2 text-3xl font-semibold tracking-tight">{unread}</p>
          <Link className="mt-1 inline-block text-xs font-medium text-emerald-800 hover:underline" href="/portal/messages">
            Open messages
          </Link>
        </div>
      </div>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold">Your learners</h2>
        {children.length === 0 ? (
          <p className="card card-pad text-sm text-slate-500">
            No learners are linked to your guardian record yet. Contact the school office.
          </p>
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {children.map((child) => (
              <article key={child.id} className="card card-pad">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-lg font-semibold tracking-tight">
                      {child.firstName} {child.lastName}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      <span className="font-mono">{child.admissionNo}</span> ·{" "}
                      {child.className ?? "No class"} · {child.relationship.toLowerCase()}
                    </p>
                  </div>
                  <span className="badge bg-emerald-50 text-emerald-700">
                    {child.isPrimary ? "Primary contact" : "Linked guardian"}
                  </span>
                </div>

                <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <dt className="text-xs text-slate-500">Fee balance</dt>
                    <dd className="mt-0.5 font-mono font-semibold">
                      {formatMoney(child.balanceCents, tenant.currency)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Open invoices</dt>
                    <dd className="mt-0.5 font-medium">{child.openInvoiceCount}</dd>
                  </div>
                  <div>
                    <dt className="flex items-center gap-1 text-xs text-slate-500">
                      <CalendarClock className="size-3.5" aria-hidden /> Next due
                    </dt>
                    <dd className="mt-0.5">{formatDate(child.nextDueDate, tenant.timezone)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Campus</dt>
                    <dd className="mt-0.5">{child.campusName ?? "—"}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Attendance today</dt>
                    <dd className="mt-0.5">
                      <TodayBadge status={todayAttendance[child.id]} />
                    </dd>
                  </div>
                </dl>

                <Link
                  className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-emerald-800 hover:underline"
                  href={`/portal/children/${child.id}`}
                >
                  <Wallet className="size-4" aria-hidden /> View fee statement
                  <ArrowRight className="size-3.5" aria-hidden />
                </Link>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="card overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <Megaphone className="size-4 text-slate-400" aria-hidden /> Latest messages
          </h2>
          <Link className="text-sm font-medium text-emerald-800 hover:underline" href="/portal/messages">
            View all
          </Link>
        </div>
        {messages.length === 0 ? (
          <p className="px-5 py-8 text-sm text-slate-500">No messages from the school yet.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {messages.map((message) => (
              <li key={message.id}>
                <Link className="flex items-start gap-3 px-5 py-4 hover:bg-slate-50" href={`/portal/messages/${message.id}`}>
                  <span
                    className={[
                      "mt-1.5 size-2 shrink-0 rounded-full",
                      message.read ? "bg-slate-300" : "bg-amber-500",
                    ].join(" ")}
                    aria-hidden
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium text-slate-900">{message.title}</span>
                    <span className="mt-0.5 block truncate text-xs text-slate-500">
                      {message.preview}
                    </span>
                  </span>
                  <span className="shrink-0 text-xs text-slate-400">
                    {formatDate(message.approvedAt ?? message.createdAt, tenant.timezone)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
