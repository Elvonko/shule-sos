"use client";

import { useActionState } from "react";
import type { FormState } from "@/lib/forms";
import { EMPTY_FORM_STATE } from "@/lib/forms";
import { formatMoney } from "@/lib/money";

type StudentOption = {
  id: string;
  firstName: string;
  lastName: string;
  admissionNo: string;
  schoolClass: { name: string } | null;
};

type FeeItemOption = {
  id: string;
  name: string;
  amountCents: number;
  schoolClass: { name: string } | null;
  academicYear: { name: string } | null;
};

type YearOption = { id: string; name: string };

export function InvoiceForm({
  action,
  students,
  feeItems,
  academicYears,
  currency,
  initialStudentId,
}: {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  students: StudentOption[];
  feeItems: FeeItemOption[];
  academicYears: YearOption[];
  currency: string;
  initialStudentId?: string;
}) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(
    action,
    EMPTY_FORM_STATE,
  );
  const error = (name: string) => state.fieldErrors?.[name]?.[0];

  return (
    <form action={formAction} className="space-y-6" noValidate>
      {state.error ? (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {state.error}
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="studentId">Student</label>
          <select className="input" id="studentId" name="studentId" defaultValue={initialStudentId ?? ""} required>
            <option value="" disabled>Select a learner…</option>
            {students.map((student) => (
              <option key={student.id} value={student.id}>
                {student.lastName}, {student.firstName} ({student.admissionNo})
              </option>
            ))}
          </select>
          {error("studentId") ? <p className="field-error">{error("studentId")}</p> : null}
        </div>
        <div>
          <label className="label" htmlFor="academicYearId">Academic year</label>
          <select className="input" id="academicYearId" name="academicYearId" defaultValue="">
            <option value="">Not set</option>
            {academicYears.map((year) => (
              <option key={year.id} value={year.id}>{year.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="dueDate">Due date</label>
          <input className="input" id="dueDate" name="dueDate" type="date" />
          {error("dueDate") ? <p className="field-error">{error("dueDate")}</p> : null}
        </div>
      </div>

      <fieldset>
        <legend className="text-sm font-semibold text-slate-900">Fee items</legend>
        <p className="hint">Tick every item to bill. Amounts are fixed by the fee structure.</p>
        <div className="mt-3 max-h-72 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200">
          {feeItems.length === 0 ? (
            <p className="px-3 py-6 text-sm text-slate-500">
              No active fee items yet. Add them under Fee items first.
            </p>
          ) : (
            feeItems.map((item) => (
              <label key={item.id} className="flex cursor-pointer items-start gap-3 px-3 py-2.5 hover:bg-slate-50">
                <input
                  type="checkbox"
                  name="feeItemIds"
                  value={item.id}
                  className="mt-0.5 size-4 rounded border-slate-300"
                />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium text-slate-900">{item.name}</span>
                  <span className="block text-xs text-slate-500">
                    {[item.schoolClass?.name ?? "All classes", item.academicYear?.name ?? "Any year"].join(" · ")}
                  </span>
                </span>
                <span className="font-mono text-sm text-slate-700">{formatMoney(item.amountCents, currency)}</span>
              </label>
            ))
          )}
        </div>
        {error("feeItemIds") ? <p className="field-error">{error("feeItemIds")}</p> : null}
      </fieldset>

      <fieldset className="rounded-lg border border-dashed border-slate-300 p-4">
        <legend className="px-1 text-sm font-semibold text-slate-900">Custom line (optional)</legend>
        <div className="grid gap-4 sm:grid-cols-[1fr_180px]">
          <div>
            <label className="label" htmlFor="customDescription">Description</label>
            <input className="input" id="customDescription" name="customDescription" maxLength={120} placeholder="e.g. Boarding deposit" />
            {error("customDescription") ? <p className="field-error">{error("customDescription")}</p> : null}
          </div>
          <div>
            <label className="label" htmlFor="customAmount">Amount ({currency})</label>
            <input className="input" id="customAmount" name="customAmount" inputMode="decimal" maxLength={20} placeholder="0.00" />
            {error("customAmount") ? <p className="field-error">{error("customAmount")}</p> : null}
          </div>
        </div>
      </fieldset>

      <div>
        <label className="label" htmlFor="notes">Notes</label>
        <textarea className="input min-h-20" id="notes" name="notes" maxLength={1000} />
      </div>

      <button className="btn btn-primary" type="submit" disabled={pending}>
        {pending ? "Issuing…" : "Issue invoice"}
      </button>
    </form>
  );
}
