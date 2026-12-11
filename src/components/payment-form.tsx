"use client";

import { useActionState, useState } from "react";
import type { FormState } from "@/lib/forms";
import { EMPTY_FORM_STATE } from "@/lib/forms";
import { formatMoney } from "@/lib/money";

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
  studentId?: string;
  studentName?: string;
};

export function PaymentForm({
  action,
  students,
  invoices,
  currency,
  initialStudentId,
  initialInvoiceId,
  lockStudent = false,
  lockInvoice = false,
}: {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  students: StudentOption[];
  invoices: InvoiceOption[];
  currency: string;
  initialStudentId?: string;
  initialInvoiceId?: string;
  lockStudent?: boolean;
  lockInvoice?: boolean;
}) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(
    action,
    EMPTY_FORM_STATE,
  );
  const [studentId, setStudentId] = useState(initialStudentId ?? "");
  const error = (name: string) => state.fieldErrors?.[name]?.[0];

  const visibleInvoices = studentId
    ? invoices.filter((invoice) => !invoice.studentId || invoice.studentId === studentId)
    : [];

  return (
    <form action={formAction} className="space-y-4" noValidate>
      {state.error ? (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {state.error}
        </div>
      ) : null}
      {state.saved ? (
        <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          Payment recorded.
        </div>
      ) : null}

      {lockStudent && initialStudentId ? <input type="hidden" name="studentId" value={initialStudentId} /> : null}
      {lockInvoice && initialInvoiceId ? <input type="hidden" name="invoiceId" value={initialInvoiceId} /> : null}

      <div className="grid gap-4 sm:grid-cols-2">
        {!lockStudent ? (
          <div>
            <label className="label" htmlFor="studentId">Student</label>
            <select
              className="input"
              id="studentId"
              name="studentId"
              value={studentId}
              onChange={(event) => setStudentId(event.target.value)}
              required
            >
              <option value="" disabled>Select a learner…</option>
              {students.map((student) => (
                <option key={student.id} value={student.id}>
                  {student.lastName}, {student.firstName} ({student.admissionNo})
                </option>
              ))}
            </select>
            {error("studentId") ? <p className="field-error">{error("studentId")}</p> : null}
          </div>
        ) : (
          <div>
            <span className="label">Student</span>
            <p className="input bg-slate-50 text-slate-600">
              {students[0] ? `${students[0].firstName} ${students[0].lastName} (${students[0].admissionNo})` : "—"}
            </p>
          </div>
        )}

        {!lockInvoice ? (
          <div>
            <label className="label" htmlFor="invoiceId">Apply to invoice</label>
            <select
              className="input"
              id="invoiceId"
              name="invoiceId"
              defaultValue=""
              disabled={!studentId}
              required={visibleInvoices.length > 0}
            >
              {visibleInvoices.length > 0 ? (
                <option value="" disabled>Select an invoice…</option>
              ) : (
                <option value="">No open invoices — record as credit</option>
              )}
              {visibleInvoices.map((invoice) => {
                const balance = invoice.totalCents - invoice.paidCents;
                return (
                  <option key={invoice.id} value={invoice.id}>
                    {invoice.invoiceNo}
                    {invoice.studentName ? ` · ${invoice.studentName}` : ""} · balance {formatMoney(balance, currency)}
                  </option>
                );
              })}
            </select>
            <p className="hint">
              {visibleInvoices.length > 0
                ? "The invoice balance updates as soon as the receipt is saved."
                : "This learner has no open invoices, so the receipt is held as credit."}
            </p>
          </div>
        ) : null}

        <div>
          <label className="label" htmlFor="amount">Amount ({currency})</label>
          <input className="input" id="amount" name="amount" inputMode="decimal" required maxLength={20} placeholder="0.00" />
          {error("amount") ? <p className="field-error">{error("amount")}</p> : null}
        </div>

        <div>
          <label className="label" htmlFor="method">Method</label>
          <select className="input" id="method" name="method" defaultValue="MPESA">
            <option value="MPESA">M-Pesa</option>
            <option value="CASH">Cash</option>
            <option value="BANK">Bank transfer</option>
            <option value="CHEQUE">Cheque</option>
            <option value="OTHER">Other</option>
          </select>
          {error("method") ? <p className="field-error">{error("method")}</p> : null}
        </div>

        <div>
          <label className="label" htmlFor="reference">Reference</label>
          <input className="input" id="reference" name="reference" maxLength={60} placeholder="M-Pesa code, cheque or bank ref" />
          {error("reference") ? <p className="field-error">{error("reference")}</p> : null}
        </div>

        <div>
          <label className="label" htmlFor="paidAt">Paid on</label>
          <input className="input" id="paidAt" name="paidAt" type="date" />
          {error("paidAt") ? <p className="field-error">{error("paidAt")}</p> : null}
        </div>
      </div>

      {visibleInvoices.length > 0 ? (
        <p className="text-xs text-slate-500">
          Outstanding on this learner:{" "}
          {formatMoney(
            visibleInvoices.reduce((sum, invoice) => sum + Math.max(0, invoice.totalCents - invoice.paidCents), 0),
            currency,
          )}
        </p>
      ) : null}

      <div>
        <label className="label" htmlFor="notes">Notes</label>
        <textarea className="input min-h-16" id="notes" name="notes" maxLength={500} />
      </div>

      <button className="btn btn-primary" type="submit" disabled={pending}>
        {pending ? "Recording…" : "Record payment"}
      </button>
    </form>
  );
}
