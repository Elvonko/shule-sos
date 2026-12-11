import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CalendarClock, ClipboardCheck } from "lucide-react";
import { requireSession } from "@/lib/auth";
import {
  ATTENDANCE_LABELS,
  ATTENDANCE_STYLES,
  isAttendanceStatus,
} from "@/lib/attendance";
import { formatDate, formatDateTime, statusStyle, titleCase } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import {
  getPortalChild,
  getPortalChildAttendance,
  getPortalChildTimetable,
  getPortalGuardian,
} from "@/lib/repositories/portal";
import { listTimetablePeriods } from "@/lib/repositories/timetable";
import { TimetableBoard } from "@/components/timetable-board";

export const metadata: Metadata = { title: "Learner record" };

export default async function PortalChildPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { tenant, session } = await requireSession();
  const guardian = await getPortalGuardian(tenant.id, session.user.id);
  if (!guardian) notFound();

  const { id } = await params;
  const record = await getPortalChild(tenant.id, guardian.id, id);
  if (!record) notFound();
  const [attendance, timetable, timetablePeriods] = await Promise.all([
    getPortalChildAttendance(tenant.id, guardian.id, id, 14),
    getPortalChildTimetable(tenant.id, guardian.id, id),
    listTimetablePeriods(tenant.id),
  ]);

  const { student, statement } = record;

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <Link className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900" href="/portal">
        <ArrowLeft className="size-4" aria-hidden /> Back to portal
      </Link>

      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Fee statement</h1>
        <p className="mt-1 text-sm text-slate-600">
          {student.firstName} {student.lastName} ·{" "}
          <span className="font-mono">{student.admissionNo}</span> ·{" "}
          {student.schoolClass?.name ?? "No class"}
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="card card-pad">
          <p className="text-sm text-slate-500">Invoiced</p>
          <p className="mt-1 font-mono text-xl font-semibold">
            {formatMoney(statement.invoicedCents, tenant.currency)}
          </p>
        </div>
        <div className="card card-pad">
          <p className="text-sm text-slate-500">Paid</p>
          <p className="mt-1 font-mono text-xl font-semibold text-emerald-700">
            {formatMoney(statement.paidCents, tenant.currency)}
          </p>
        </div>
        <div className="card card-pad">
          <p className="text-sm text-slate-500">Balance</p>
          <p className="mt-1 font-mono text-xl font-semibold">
            {formatMoney(statement.balanceCents, tenant.currency)}
          </p>
        </div>
      </div>

      <section className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              <ClipboardCheck className="size-4 text-slate-400" aria-hidden /> Attendance
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              The last {attendance?.records.length ?? 0} marked day
              {attendance?.records.length === 1 ? "" : "s"} recorded by the school.
            </p>
          </div>
          {attendance && attendance.counts.marked > 0 ? (
            <span className="badge bg-emerald-50 text-emerald-700">
              {attendance.rate}% present or late
            </span>
          ) : null}
        </div>

        {!attendance || attendance.records.length === 0 ? (
          <p className="px-5 py-8 text-sm text-slate-500">
            No attendance has been recorded for this learner yet.
          </p>
        ) : (
          <>
            <div className="grid gap-3 border-b border-slate-100 px-5 py-4 sm:grid-cols-4">
              {[
                ["Present", attendance.counts.present + attendance.counts.late],
                ["Absent", attendance.counts.absent],
                ["Excused", attendance.counts.excused],
                ["Marked days", attendance.counts.marked],
              ].map(([label, value]) => (
                <div key={String(label)}>
                  <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">{label}</p>
                  <p className="mt-1 font-mono text-lg font-semibold">{value}</p>
                </div>
              ))}
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="th">Date</th>
                    <th className="th">Status</th>
                    <th className="th">Note</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {attendance.records.map((recordRow) => (
                    <tr key={recordRow.id}>
                      <td className="td text-sm">{formatDate(recordRow.date, tenant.timezone)}</td>
                      <td className="td">
                        {isAttendanceStatus(recordRow.status) ? (
                          <span className={["badge", ATTENDANCE_STYLES[recordRow.status]].join(" ")}>
                            {ATTENDANCE_LABELS[recordRow.status]}
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400">{recordRow.status}</span>
                        )}
                      </td>
                      <td className="td text-sm text-slate-500">{recordRow.note ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      <section className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              <CalendarClock className="size-4 text-slate-400" aria-hidden /> Class timetable
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {timetable?.schoolClass
                ? `${timetable.schoolClass.name} · ${timetable.academicYear?.name ?? "current year"} · ${timetable.slots.length} lesson${timetable.slots.length === 1 ? "" : "s"} each week.`
                : "No class timetable has been published for this learner yet."}
            </p>
          </div>
        </div>

        {!timetable || !timetable.schoolClass ? (
          <p className="px-5 py-8 text-sm text-slate-500">
            This learner has not been placed in a class yet.
          </p>
        ) : timetable.slots.length === 0 || timetablePeriods.length === 0 ? (
          <p className="px-5 py-8 text-sm text-slate-500">
            The school has not published the weekly timetable for this class yet.
          </p>
        ) : (
          <TimetableBoard periods={timetablePeriods} slots={timetable.slots} />
        )}
      </section>

      <section className="card overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="text-sm font-semibold">Invoices</h2>
        </div>
        {statement.invoices.length === 0 ? (
          <p className="px-5 py-8 text-sm text-slate-500">No invoices issued yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200">
              <thead className="bg-slate-50">
                <tr>
                  <th className="th">Invoice</th>
                  <th className="th">Due</th>
                  <th className="th text-right">Total</th>
                  <th className="th text-right">Paid</th>
                  <th className="th text-right">Balance</th>
                  <th className="th">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {statement.invoices.map((invoice) => (
                  <tr key={invoice.id}>
                    <td className="td font-mono text-xs">{invoice.invoiceNo}</td>
                    <td className="td text-sm text-slate-500">
                      {formatDate(invoice.dueDate, tenant.timezone)}
                    </td>
                    <td className="td text-right font-mono">
                      {formatMoney(invoice.totalCents, invoice.currency)}
                    </td>
                    <td className="td text-right font-mono text-emerald-700">
                      {formatMoney(invoice.paidCents, invoice.currency)}
                    </td>
                    <td className="td text-right font-mono font-semibold">
                      {formatMoney(Math.max(0, invoice.totalCents - invoice.paidCents), invoice.currency)}
                    </td>
                    <td className="td">
                      <span className={["badge", statusStyle(invoice.status)].join(" ")}>
                        {titleCase(invoice.status)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="text-sm font-semibold">Payments received ({statement.payments.length})</h2>
        </div>
        {statement.payments.length === 0 ? (
          <p className="px-5 py-8 text-sm text-slate-500">No payments recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200">
              <thead className="bg-slate-50">
                <tr>
                  <th className="th">Receipt</th>
                  <th className="th">Invoice</th>
                  <th className="th">When</th>
                  <th className="th">Method</th>
                  <th className="th">Reference</th>
                  <th className="th text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {statement.payments.map((payment) => (
                  <tr key={payment.id}>
                    <td className="td font-mono text-xs">{payment.receiptNo}</td>
                    <td className="td font-mono text-xs">
                      {payment.invoice?.invoiceNo ?? "Credit"}
                    </td>
                    <td className="td text-sm">
                      {formatDateTime(payment.paidAt, tenant.timezone)}
                    </td>
                    <td className="td">{titleCase(payment.method.toLowerCase())}</td>
                    <td className="td font-mono text-xs">{payment.reference ?? "—"}</td>
                    <td className="td text-right font-mono font-medium text-emerald-700">
                      {formatMoney(payment.amountCents, payment.currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <p className="text-xs text-slate-500">
        To query a receipt or arrange a payment plan, contact the school bursar. The portal is
        read-only; payments are recorded by the school.
      </p>
    </div>
  );
}
