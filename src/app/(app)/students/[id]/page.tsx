import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ClipboardCheck, Pencil } from "lucide-react";
import { requireSession } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { ATTENDANCE_LABELS, ATTENDANCE_STYLES, isAttendanceStatus } from "@/lib/attendance";
import { getStudent } from "@/lib/repositories/students";
import { listGuardians } from "@/lib/repositories/guardians";
import { getStudentAttendance } from "@/lib/repositories/attendance";
import { getStudentFeeStatement } from "@/lib/repositories/fees";
import { formatDate, statusStyle, titleCase, initials } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { LinkGuardianForm } from "@/components/link-guardian-form";
import { linkGuardianAction, unlinkGuardianAction } from "../actions";

export const metadata: Metadata = { title: "Student" };

export default async function StudentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { tenant, session } = await requireSession();
  const { id } = await params;
  const student = await getStudent(tenant.id, id);
  if (!student) notFound();

  const canWriteStudents = can(session.role, "students:write");
  const canWriteGuardians = can(session.role, "guardians:write");
  const allGuardians = canWriteGuardians ? await listGuardians(tenant.id) : [];
  const linkedIds = new Set(student.guardians.map((link) => link.guardianId));
  const availableGuardians = allGuardians.filter((g) => !linkedIds.has(g.id));
  const linkAction = linkGuardianAction.bind(null, student.id);
  const feeStatement = can(session.role, "fees:read")
    ? await getStudentFeeStatement(tenant.id, student.id)
    : null;
  const attendance = can(session.role, "attendance:read")
    ? await getStudentAttendance(tenant.id, student.id, 20)
    : null;

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <Link className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900" href="/students">
        <ArrowLeft className="size-4" aria-hidden /> Back to students
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-4">
          <span className="grid size-14 place-items-center rounded-full bg-emerald-100 text-lg font-semibold text-emerald-800">
            {initials(student.firstName, student.lastName)}
          </span>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">
              {student.firstName} {student.middleName ? `${student.middleName} ` : ""}{student.lastName}
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              <span className="font-mono">{student.admissionNo}</span> · {student.schoolClass?.name ?? "No class"} · {student.campus?.name ?? "No campus"}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className={["badge", statusStyle(student.status)].join(" ")}>{titleCase(student.status)}</span>
          {canWriteStudents ? (
            <Link className="btn btn-secondary" href={`/students/${student.id}/edit`}>
              <Pencil className="size-4" aria-hidden /> Edit
            </Link>
          ) : null}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <section className="card card-pad lg:col-span-2">
          <h2 className="text-sm font-semibold">Learner details</h2>
          <dl className="mt-4 grid gap-x-6 gap-y-4 sm:grid-cols-2">
            {[
              ["Gender", titleCase(student.gender.toLowerCase())],
              ["Date of birth", formatDate(student.dateOfBirth, tenant.timezone)],
              ["Academic year", student.academicYear?.name ?? "—"],
              ["Campus", student.campus?.name ?? "—"],
              ["Class", student.schoolClass?.name ?? "—"],
              ["Admission date", formatDate(student.admissionDate, tenant.timezone)],
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs font-medium tracking-wide text-slate-500 uppercase">{label}</dt>
                <dd className="mt-1 text-sm text-slate-900">{value}</dd>
              </div>
            ))}
          </dl>
          {student.notes ? (
            <div className="mt-5 border-t border-slate-200 pt-4">
              <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">Notes</p>
              <p className="mt-1 text-sm whitespace-pre-wrap text-slate-700">{student.notes}</p>
            </div>
          ) : null}
        </section>

        <section className="card card-pad">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">Guardians</h2>
            <span className="text-xs text-slate-500">{student.guardians.length} linked</span>
          </div>

          {student.guardians.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">No guardians linked yet.</p>
          ) : (
            <ul className="mt-4 space-y-3">
              {student.guardians.map((link) => (
                <li key={link.id} className="rounded-lg border border-slate-200 p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-medium text-slate-900">
                        {link.guardian.firstName} {link.guardian.lastName}
                        {link.isPrimary ? <span className="ml-2 badge bg-emerald-50 text-emerald-700">Primary</span> : null}
                      </p>
                      <p className="text-xs text-slate-500">{titleCase(link.relationship.toLowerCase())} · {link.guardian.phone}</p>
                    </div>
                    {canWriteGuardians ? (
                      <form action={unlinkGuardianAction}>
                        <input type="hidden" name="studentId" value={student.id} />
                        <input type="hidden" name="guardianId" value={link.guardianId} />
                        <button className="text-xs font-medium text-red-600 hover:underline" type="submit">Remove</button>
                      </form>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          )}

          {canWriteGuardians ? (
            <div className="mt-5 border-t border-slate-200 pt-4">
              <h3 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Link a guardian</h3>
              {availableGuardians.length === 0 ? (
                <p className="mt-2 text-sm text-slate-500">
                  No other guardians available. <Link className="font-medium text-emerald-800 hover:underline" href="/guardians/new">Create one</Link>.
                </p>
              ) : (
                <LinkGuardianForm action={linkAction} guardians={availableGuardians} />
              )}
            </div>
          ) : null}
        </section>
      </div>

      {attendance ? (
        <section className="card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
            <div>
              <h2 className="flex items-center gap-2 text-sm font-semibold">
                <ClipboardCheck className="size-4 text-slate-400" aria-hidden /> Attendance
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Last {attendance.records.length} marked day{attendance.records.length === 1 ? "" : "s"}
                {attendance.counts.marked > 0 ? ` · ${attendance.rate}% present or late` : ""}
              </p>
            </div>
            {student.schoolClass ? (
              <Link
                className="text-sm font-medium text-emerald-800 hover:underline"
                href={`/attendance?classId=${student.schoolClass.id}`}
              >
                Open class register
              </Link>
            ) : null}
          </div>

          {attendance.records.length === 0 ? (
            <p className="px-5 py-8 text-sm text-slate-500">No attendance recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="th">Date</th>
                    <th className="th">Status</th>
                    <th className="th">Note</th>
                    <th className="th">Marked by</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {attendance.records.slice(0, 10).map((record) => (
                    <tr key={record.id}>
                      <td className="td text-sm">{formatDate(record.date, tenant.timezone)}</td>
                      <td className="td">
                        {isAttendanceStatus(record.status) ? (
                          <span className={["badge", ATTENDANCE_STYLES[record.status]].join(" ")}>
                            {ATTENDANCE_LABELS[record.status]}
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400">{record.status}</span>
                        )}
                      </td>
                      <td className="td text-sm text-slate-500">{record.note ?? "—"}</td>
                      <td className="td text-sm text-slate-500">
                        {record.recordedBy
                          ? `${record.recordedBy.firstName} ${record.recordedBy.lastName}`
                          : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : null}

      {feeStatement ? (
        <section className="card card-pad">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold">Fees</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                {feeStatement.invoices.length} invoice{feeStatement.invoices.length === 1 ? "" : "s"} ·{" "}
                {feeStatement.payments.length} payment{feeStatement.payments.length === 1 ? "" : "s"}
              </p>
            </div>
            <Link className="text-sm font-medium text-emerald-800 hover:underline" href={`/fees/students/${student.id}`}>
              Open full statement
            </Link>
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <div>
              <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">Invoiced</p>
              <p className="mt-1 font-mono text-lg font-semibold">{formatMoney(feeStatement.invoicedCents, tenant.currency)}</p>
            </div>
            <div>
              <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">Paid</p>
              <p className="mt-1 font-mono text-lg font-semibold text-emerald-700">{formatMoney(feeStatement.paidCents, tenant.currency)}</p>
            </div>
            <div>
              <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">Balance</p>
              <p className="mt-1 font-mono text-lg font-semibold">{formatMoney(feeStatement.balanceCents, tenant.currency)}</p>
            </div>
          </div>
        </section>
      ) : null}
    </div>
  );
}
