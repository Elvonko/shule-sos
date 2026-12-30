"use client";

import { useActionState, useState } from "react";
import { AlertTriangle, CheckCircle2, XCircle } from "lucide-react";
import type { FormState } from "@/lib/forms";
import { EMPTY_FORM_STATE } from "@/lib/forms";
import { formatDateTime } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { ignoreMpesaAction, matchMpesaAction } from "./actions";

type StudentOption = {
  id: string;
  firstName: string;
  lastName: string;
  admissionNo: string;
};

type InvoiceOption = {
  id: string;
  invoiceNo: string;
  totalCents: number;
  paidCents: number;
  studentId: string;
};

export type MpesaReviewTransaction = {
  id: string;
  transId: string;
  amountCents: number;
  currency: string;
  accountReference: string | null;
  msisdn: string | null;
  transTime: string | null;
  matchNote: string | null;
  createdAt: Date;
};

function shortMpesaTime(value: string | null): string {
  if (!value) return "—";
  if (/^\d{14}$/.test(value)) {
    return `${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6, 8)} ${value.slice(8, 10)}:${value.slice(10, 12)}`;
  }
  return value;
}

export function MpesaReviewCard({
  transaction,
  students,
  invoices,
  timezone,
  suggestedStudentId,
  suggestedInvoiceId,
}: {
  transaction: MpesaReviewTransaction;
  students: StudentOption[];
  invoices: InvoiceOption[];
  timezone: string;
  suggestedStudentId?: string;
  suggestedInvoiceId?: string;
}) {
  const [matchState, matchAction, matching] = useActionState<FormState, FormData>(
    matchMpesaAction,
    EMPTY_FORM_STATE,
  );
  const [ignoreState, ignoreAction, ignoring] = useActionState<FormState, FormData>(
    ignoreMpesaAction,
    EMPTY_FORM_STATE,
  );
  const [studentId, setStudentId] = useState(suggestedStudentId ?? "");
  const [invoiceId, setInvoiceId] = useState(
    suggestedStudentId && suggestedInvoiceId ? suggestedInvoiceId : "",
  );

  const visibleInvoices = studentId
    ? invoices.filter((invoice) => invoice.studentId === studentId)
    : [];
  const error = (state: FormState, name: string) => state.fieldErrors?.[name]?.[0];

  function changeStudent(nextStudentId: string) {
    setStudentId(nextStudentId);
    // An invoice belongs to exactly one learner, so clear the selection when the
    // learner changes instead of submitting a now-invalid pair.
    setInvoiceId(
      nextStudentId === suggestedStudentId && suggestedInvoiceId ? suggestedInvoiceId : "",
    );
  }

  return (
    <article className="rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="font-mono text-sm font-semibold tracking-tight text-slate-900">
            {transaction.transId}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            {transaction.accountReference ? `Ref ${transaction.accountReference}` : "No account reference"}
            {transaction.msisdn ? ` · ${transaction.msisdn}` : ""}
            {` · received ${formatDateTime(transaction.createdAt, timezone)}`}
          </p>
          <p className="text-xs text-slate-400">M-Pesa time {shortMpesaTime(transaction.transTime)}</p>
        </div>
        <p className="font-mono text-xl font-semibold text-slate-900">
          {formatMoney(transaction.amountCents, transaction.currency)}
        </p>
      </div>

      {transaction.matchNote ? (
        <p className="mt-3 flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
          {transaction.matchNote}
        </p>
      ) : null}

      {matchState.saved ? (
        <p className="mt-3 flex items-center gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          <CheckCircle2 className="size-4" aria-hidden /> Receipt matched to the invoice.
        </p>
      ) : (
        <form action={matchAction} className="mt-4 space-y-3" noValidate>
          <input type="hidden" name="transactionId" value={transaction.id} />
          {matchState.error ? (
            <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              {matchState.error}
            </p>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor={`student-${transaction.id}`}>Student</label>
              <select
                className="input"
                id={`student-${transaction.id}`}
                name="studentId"
                value={studentId}
                onChange={(event) => changeStudent(event.target.value)}
                required
              >
                <option value="" disabled>Select a learner…</option>
                {students.map((student) => (
                  <option key={student.id} value={student.id}>
                    {student.lastName}, {student.firstName} ({student.admissionNo})
                  </option>
                ))}
              </select>
              {error(matchState, "studentId") ? (
                <p className="field-error">{error(matchState, "studentId")}</p>
              ) : null}
            </div>
            <div>
              <label className="label" htmlFor={`invoice-${transaction.id}`}>Apply to invoice</label>
              <select
                className="input"
                id={`invoice-${transaction.id}`}
                name="invoiceId"
                value={invoiceId}
                onChange={(event) => setInvoiceId(event.target.value)}
                required
                disabled={!studentId || visibleInvoices.length === 0}
              >
                <option value="" disabled>
                  {studentId && visibleInvoices.length === 0 ? "No open invoices" : "Select an invoice…"}
                </option>
                {visibleInvoices.map((invoice) => (
                  <option key={invoice.id} value={invoice.id}>
                    {invoice.invoiceNo} · balance{" "}
                    {formatMoney(invoice.totalCents - invoice.paidCents, transaction.currency)}
                  </option>
                ))}
              </select>
              {error(matchState, "invoiceId") ? (
                <p className="field-error">{error(matchState, "invoiceId")}</p>
              ) : null}
            </div>
          </div>

          <button
            className="btn btn-primary"
            type="submit"
            disabled={matching || !studentId || visibleInvoices.length === 0}
          >
            {matching ? "Applying…" : "Match and apply"}
          </button>
          <p className="hint">
            The full receipt is applied once; automatic split allocations use the learner's oldest open invoices.
          </p>
        </form>
      )}

      {!matchState.saved ? (
        <details className="mt-4 rounded-lg border border-slate-200 px-4 py-3">
          <summary className="cursor-pointer text-sm font-medium text-slate-700">
            Ignore this receipt
          </summary>
          <form action={ignoreAction} className="mt-3 space-y-2" noValidate>
            <input type="hidden" name="transactionId" value={transaction.id} />
            {ignoreState.error ? (
              <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
                {ignoreState.error}
              </p>
            ) : null}
            {ignoreState.saved ? (
              <p className="flex items-center gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
                <CheckCircle2 className="size-4" aria-hidden /> Receipt ignored.
              </p>
            ) : (
              <>
                <label className="label" htmlFor={`reason-${transaction.id}`}>Reason</label>
                <input
                  className="input"
                  id={`reason-${transaction.id}`}
                  name="reason"
                  maxLength={200}
                  minLength={3}
                  required
                  placeholder="e.g. Duplicate of a receipt already recorded"
                />
                {error(ignoreState, "reason") ? (
                  <p className="field-error">{error(ignoreState, "reason")}</p>
                ) : null}
                <button
                  className="btn btn-secondary text-red-700"
                  type="submit"
                  disabled={ignoring}
                >
                  <XCircle className="size-4" aria-hidden />
                  {ignoring ? "Ignoring…" : "Ignore receipt"}
                </button>
              </>
            )}
          </form>
        </details>
      ) : null}
    </article>
  );
}
