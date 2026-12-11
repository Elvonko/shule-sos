import type { Metadata } from "next";
import Link from "next/link";
import { Activity, GraduationCap, ShieldCheck, UserRound, Users, Wallet } from "lucide-react";
import { requireSession } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { getDashboardStats, countActiveSessions } from "@/lib/repositories/overview";
import { getFeeSummary } from "@/lib/repositories/fees";
import { formatDate, formatDateTime, initials, statusStyle, titleCase } from "@/lib/format";
import { formatMoney } from "@/lib/money";

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const { tenant, session } = await requireSession();
  const showFees = can(session.role, "fees:read");
  const [stats, activeSessions, feeSummary] = await Promise.all([
    getDashboardStats(tenant.id),
    countActiveSessions(tenant.id),
    showFees ? getFeeSummary(tenant.id) : Promise.resolve(null),
  ]);

  const cards = [
    { label: "Students", value: stats.students, hint: `${stats.activeStudents} active`, icon: GraduationCap },
    { label: "Guardians", value: stats.guardians, hint: "linked contacts", icon: UserRound },
    ...(feeSummary
      ? [{
          label: "Fees outstanding",
          value: formatMoney(feeSummary.outstandingCents, tenant.currency),
          hint: `${feeSummary.invoiceCount} invoices issued`,
          icon: Wallet,
        }]
      : []),
    { label: "Staff", value: stats.staff, hint: "tenant memberships", icon: Users },
    { label: "Live sessions", value: activeSessions, hint: "database-backed", icon: ShieldCheck },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
          <p className="mt-1 text-sm text-slate-600">
            {tenant.name} · signed in as {session.user.firstName} {session.user.lastName}
          </p>
        </div>
        {can(session.role, "students:write") ? (
          <Link className="btn btn-primary" href="/students/new">Add student</Link>
        ) : null}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className="card card-pad">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-slate-500">{card.label}</p>
                  <p className="mt-2 text-3xl font-semibold tracking-tight">{card.value}</p>
                  <p className="mt-1 text-xs text-slate-500">{card.hint}</p>
                </div>
                <span className="grid size-10 place-items-center rounded-lg bg-emerald-50 text-emerald-700">
                  <Icon className="size-5" aria-hidden />
                </span>
              </div>
            </div>
          );
        })}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <section className="card overflow-hidden lg:col-span-2">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <h2 className="text-sm font-semibold">Recently added learners</h2>
            <Link className="text-sm font-medium text-emerald-800 hover:underline" href="/students">View all</Link>
          </div>
          {stats.recentStudents.length === 0 ? (
            <p className="px-5 py-8 text-sm text-slate-500">No students yet.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {stats.recentStudents.map((student) => (
                <li key={student.id}>
                  <Link className="flex items-center gap-3 px-5 py-3 hover:bg-slate-50" href={`/students/${student.id}`}>
                    <span className="grid size-9 shrink-0 place-items-center rounded-full bg-slate-100 text-xs font-semibold text-slate-600">
                      {initials(student.firstName, student.lastName)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-slate-900">{student.firstName} {student.lastName}</span>
                      <span className="block text-xs text-slate-500">
                        {student.admissionNo} · {student.schoolClass?.name ?? "No class"} · added {formatDate(student.createdAt, tenant.timezone)}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card card-pad">
          <h2 className="text-sm font-semibold">Students by status</h2>
          <ul className="mt-4 space-y-3">
            {stats.byStatus.length === 0 ? (
              <li className="text-sm text-slate-500">No students yet.</li>
            ) : (
              stats.byStatus.map((row) => {
                const pct = stats.students ? Math.round((row.count / stats.students) * 100) : 0;
                return (
                  <li key={row.status}>
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-medium text-slate-700">{titleCase(row.status)}</span>
                      <span className="text-slate-500">{row.count} · {pct}%</span>
                    </div>
                    <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100">
                      <div className="h-full rounded-full bg-emerald-600" style={{ width: `${pct}%` }} />
                    </div>
                  </li>
                );
              })
            )}
          </ul>
        </section>
      </div>

      <section className="card overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <Activity className="size-4 text-slate-400" aria-hidden /> Recent activity
          </h2>
          {can(session.role, "audit:read") ? (
            <Link className="text-sm font-medium text-emerald-800 hover:underline" href="/audit">Full audit log</Link>
          ) : null}
        </div>
        {stats.recentAudit.length === 0 ? (
          <p className="px-5 py-8 text-sm text-slate-500">No activity recorded yet.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {stats.recentAudit.map((entry) => (
              <li key={entry.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-3 text-sm">
                <span className="font-mono text-xs text-slate-500">{formatDateTime(entry.createdAt, tenant.timezone)}</span>
                <span className={["badge", statusStyle("active")].join(" ")}>{entry.action}</span>
                <span className="min-w-0 flex-1 text-slate-700">{entry.summary}</span>
                <span className="text-xs text-slate-500">{entry.actor ? `${entry.actor.firstName} ${entry.actor.lastName}` : "System"}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
