"use client";

import { useActionState, useState } from "react";
import type { FormState } from "@/lib/forms";
import { EMPTY_FORM_STATE } from "@/lib/forms";
import { initiateMpesaStkAction } from "./actions";

type StudentOption = {
  id: string;
  firstName: string;
  lastName: string;
  admissionNo: string;
};

type InvoiceOption = {
  id: string;
  invoiceNo: string;
  student: { id: string; firstName: string; lastName: string };
};

export function MpesaStkForm({
  students,
  invoices,
}: {
  students: StudentOption[];
  invoices: InvoiceOption[];
}) {
  const [studentId, setStudentId] = useState("");
  const [state, action, pending] = useActionState<FormState, FormData>(
    initiateMpesaStkAction,
    EMPTY_FORM_STATE,
  );
  const visibleInvoices = studentId
    ? invoices.filter((invoice) => invoice.student.id === studentId)
    : [];

  return (
    <section className="card card-pad">
      <h2 className="text-sm font-semibold">Request M-Pesa payment</h2>
      <p className="mt-1 text-xs text-slate-500">
        STK Push uses the invoice number as the account reference and the callback as the receipt source.
      </p>
      {state.error ? (
        <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {state.error}
        </p>
      ) : null}
      {state.saved ? (
        <p className="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          STK Push was sent.
        </p>
      ) : null}
      <form action={action} className="mt-4 grid gap-3 md:grid-cols-4" noValidate>
        <div>
          <label className="label" htmlFor="stk-student">Learner</label>
          <select
            className="input"
            id="stk-student"
            name="studentId"
            value={studentId}
            onChange={(event) => setStudentId(event.target.value)}
            required
          >
            <option value="" disabled>Select learner…</option>
            {students.map((student) => (
              <option key={student.id} value={student.id}>
                {student.lastName}, {student.firstName} ({student.admissionNo})
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="stk-invoice">Invoice</label>
          <select className="input" id="stk-invoice" name="invoiceId" required disabled={!studentId}>
            <option value="" disabled>Select invoice…</option>
            {visibleInvoices.map((invoice) => (
              <option key={invoice.id} value={invoice.id}>{invoice.invoiceNo}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="stk-phone">Phone</label>
          <input className="input" id="stk-phone" name="phone" placeholder="2547..." required />
        </div>
        <div>
          <label className="label" htmlFor="stk-amount">Amount</label>
          <input className="input" id="stk-amount" name="amount" placeholder="12500.00" required />
        </div>
        <div className="md:col-span-4">
          <button className="btn btn-primary" type="submit" disabled={pending || !studentId}>
            {pending ? "Sending…" : "Send STK Push"}
          </button>
        </div>
      </form>
    </section>
  );
}
