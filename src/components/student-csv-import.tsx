"use client";

import { useActionState, useState } from "react";
import { Download, Upload } from "lucide-react";
import type { FormState } from "@/lib/forms";
import { EMPTY_FORM_STATE } from "@/lib/forms";
import { importStudentsCsvAction } from "@/app/(app)/students/actions";

const TEMPLATE =
  "admission_no,first_name,middle_name,last_name,gender,date_of_birth,status,campus,class,academic_year,notes\n" +
  "MB-2026-001,Jane,,Doe,FEMALE,2015-04-12,active,Main Campus,Grade 4,2026,Example row\n";

export function StudentCsvImport() {
  const [state, action, pending] = useActionState<FormState, FormData>(
    importStudentsCsvAction,
    EMPTY_FORM_STATE,
  );
  const [open, setOpen] = useState(false);

  function downloadTemplate() {
    const blob = new Blob([TEMPLATE], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "learner-import-template.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <details
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
      className="card card-pad"
    >
      <summary className="cursor-pointer list-none">
        <span className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <Upload className="size-4" aria-hidden />
          Import learners from CSV
        </span>
      </summary>

      <div className="mt-4 border-t border-slate-200 pt-4">
        <p className="text-sm text-slate-600">
          Required headers: <code>admission_no</code>, <code>first_name</code>, <code>last_name</code>.
          Optional: <code>middle_name</code>, <code>gender</code>, <code>date_of_birth</code>,
          <code> status</code>, <code>campus</code>, <code>class</code>, <code>academic_year</code>, and <code>notes</code>.
        </p>
        <button
          type="button"
          className="btn btn-secondary mt-3"
          onClick={downloadTemplate}
        >
          <Download className="size-4" aria-hidden />
          Download template
        </button>

        <form action={action} className="mt-4 space-y-3" noValidate>
          <input
            className="input"
            type="file"
            name="csvFile"
            accept=".csv,text/csv"
            required
          />
          {state.error ? (
            <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              {state.error}
            </p>
          ) : null}
          {state.saved ? (
            <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-3 text-sm text-emerald-800">
              <p>
                Imported <strong>{state.imported ?? 0}</strong> learner
                {(state.imported ?? 0) === 1 ? "" : "s"}.
                {state.skipped ? ` Skipped ${state.skipped}.` : ""}
              </p>
              {state.errors && state.errors.length > 0 ? (
                <ul className="mt-2 max-h-48 list-disc overflow-auto pl-5 text-xs">
                  {state.errors.slice(0, 100).map((error) => (
                    <li key={`${error.row}-${error.admissionNo}`}>
                      Row {error.row}{error.admissionNo ? ` (${error.admissionNo})` : ""}: {error.message}
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}
          <button className="btn btn-primary" type="submit" disabled={pending}>
            {pending ? "Importing…" : "Import CSV"}
          </button>
        </form>
      </div>
    </details>
  );
}
