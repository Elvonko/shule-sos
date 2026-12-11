import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, CalendarDays } from "lucide-react";
import { requireSession } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { isValidDateKey, todayKey } from "@/lib/dates";
import { getAttendanceSummary } from "@/lib/repositories/attendance";
import { AccessDenied } from "@/components/access-denied";

export const metadata: Metadata = { title: "Attendance summary" };

function first(value: string | string[] | undefined): string {
  return typeof value === "string" ? value : "";
}

export default async function AttendanceSummaryPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { tenant, session } = await requireSession();
  if (!can(session.role, "attendance:read")) {
    return <AccessDenied permission="attendance:read" />;
  }

  const params = await searchParams;
  const today = todayKey(tenant.timezone);
  const requestedDate = first(params.date);
  const date = isValidDateKey(requestedDate) ? requestedDate : today;
  const isFuture = date > today;
  const { rows, totals, rate } = await getAttendanceSummary(tenant.id, date);

  return (
    <div className="space-y-5">
      <Link
        className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900"
        href={`/attendance?date=${date}`}
      >
        <ArrowLeft className="size-4" aria-hidden /> Back to register
      </Link>

      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Attendance summary</h1>
        <p className="mt-1 text-sm text-slate-600">
          Daily totals by class. Present rate counts present and late learners against those marked.
        </p>
      </div>

      <form method="get" action="/attendance/summary" className="card card-pad flex flex-wrap items-end gap-3">
        <div>
          <label className="label" htmlFor="date">Date</label>
          <input className="input" id="date" name="date" type="date" defaultValue={date} max={today} />
        </div>
        <button className="btn btn-primary" type="submit">
          <CalendarDays className="size-4" aria-hidden /> View day
        </button>
      </form>

      {isFuture ? (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
          This date is in the future, so no register can be saved for it.
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {[
          ["Marked", `${totals.marked} / ${totals.enrolled}`],
          ["Present", String(totals.present + totals.late)],
          ["Absent", String(totals.absent)],
          ["Excused", String(totals.excused)],
          ["Present rate", `${rate}%`],
        ].map(([label, value]) => (
          <div key={label} className="card card-pad">
            <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">{label}</p>
            <p className="mt-1 text-2xl font-semibold tracking-tight">{value}</p>
          </div>
        ))}
      </div>

      <div className="card overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="text-sm font-semibold">By class · {date}</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200">
            <thead className="bg-slate-50">
              <tr>
                <th className="th">Class</th>
                <th className="th text-right">Enrolled</th>
                <th className="th text-right">Marked</th>
                <th className="th text-right">Present</th>
                <th className="th text-right">Late</th>
                <th className="th text-right">Absent</th>
                <th className="th text-right">Excused</th>
                <th className="th text-right">Rate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {rows.length === 0 ? (
                <tr>
                  <td className="px-4 py-10 text-center text-sm text-slate-500" colSpan={8}>
                    No classes yet.
                  </td>
                </tr>
              ) : (
                rows.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50">
                    <td className="td">
                      <Link
                        className="font-medium text-emerald-800 hover:underline"
                        href={`/attendance?classId=${row.id}&date=${date}`}
                      >
                        {row.name}
                      </Link>
                    </td>
                    <td className="td text-right font-mono">{row.enrolled}</td>
                    <td className="td text-right font-mono">{row.marked}</td>
                    <td className="td text-right font-mono text-emerald-700">{row.present}</td>
                    <td className="td text-right font-mono text-amber-700">{row.late}</td>
                    <td className="td text-right font-mono text-red-700">{row.absent}</td>
                    <td className="td text-right font-mono text-sky-700">{row.excused}</td>
                    <td className="td text-right font-mono">{row.marked === 0 ? "—" : `${row.rate}%`}</td>
                  </tr>
                ))
              )}
            </tbody>
            {rows.length > 0 ? (
              <tfoot className="bg-slate-50">
                <tr>
                  <th className="td text-left font-semibold">All classes</th>
                  <td className="td text-right font-mono">{totals.enrolled}</td>
                  <td className="td text-right font-mono">{totals.marked}</td>
                  <td className="td text-right font-mono text-emerald-700">{totals.present}</td>
                  <td className="td text-right font-mono text-amber-700">{totals.late}</td>
                  <td className="td text-right font-mono text-red-700">{totals.absent}</td>
                  <td className="td text-right font-mono text-sky-700">{totals.excused}</td>
                  <td className="td text-right font-mono">{totals.marked === 0 ? "—" : `${rate}%`}</td>
                </tr>
              </tfoot>
            ) : null}
          </table>
        </div>
      </div>
    </div>
  );
}
