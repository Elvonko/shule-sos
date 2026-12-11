"use client";

import { useActionState, useState } from "react";
import { CheckCheck } from "lucide-react";
import {
  ATTENDANCE_LABELS,
  ATTENDANCE_STATUSES,
  ATTENDANCE_STYLES,
  attendanceRate,
  isAttendanceStatus,
  type AttendanceStatus,
} from "@/lib/attendance";
import type { FormState } from "@/lib/forms";
import { EMPTY_FORM_STATE } from "@/lib/forms";

type Row = {
  id: string;
  firstName: string;
  lastName: string;
  admissionNo: string;
  status: string | null;
  note: string | null;
};

export function AttendanceRegister({
  action,
  schoolClassId,
  date,
  rows,
  canWrite,
  isFuture,
}: {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  schoolClassId: string;
  date: string;
  rows: Row[];
  canWrite: boolean;
  isFuture: boolean;
}) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(
    action,
    EMPTY_FORM_STATE,
  );
  const [entries, setEntries] = useState(() =>
    rows.map((row) => ({
      studentId: row.id,
      status: (row.status && isAttendanceStatus(row.status) ? row.status : "PRESENT") as AttendanceStatus,
      note: row.note ?? "",
    })),
  );

  const counts = {
    marked: entries.length,
    present: entries.filter((entry) => entry.status === "PRESENT").length,
    late: entries.filter((entry) => entry.status === "LATE").length,
    absent: entries.filter((entry) => entry.status === "ABSENT").length,
    excused: entries.filter((entry) => entry.status === "EXCUSED").length,
  };
  const rate = attendanceRate(counts);

  if (!canWrite) {
    return (
      <div className="card overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="text-sm font-semibold">Register · {date}</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Read-only. {rows.filter((row) => row.status).length} of {rows.length} learners marked.
          </p>
        </div>
        {rows.length === 0 ? (
          <p className="px-5 py-8 text-sm text-slate-500">No active learners in this class.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200">
              <thead className="bg-slate-50">
                <tr>
                  <th className="th">Learner</th>
                  <th className="th">Status</th>
                  <th className="th">Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {rows.map((row) => (
                  <tr key={row.id}>
                    <td className="td">
                      <span className="font-medium text-slate-900">
                        {row.lastName}, {row.firstName}
                      </span>{" "}
                      <span className="font-mono text-xs text-slate-400">{row.admissionNo}</span>
                    </td>
                    <td className="td">
                      {row.status && isAttendanceStatus(row.status) ? (
                        <span className={["badge", ATTENDANCE_STYLES[row.status]].join(" ")}>
                          {ATTENDANCE_LABELS[row.status]}
                        </span>
                      ) : (
                        <span className="text-xs text-slate-400">Not marked</span>
                      )}
                    </td>
                    <td className="td text-sm text-slate-500">{row.note ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    );
  }

  return (
    <form action={formAction} className="card overflow-hidden">
      <input type="hidden" name="schoolClassId" value={schoolClassId} />
      <input type="hidden" name="date" value={date} />
      <input
        type="hidden"
        name="entries"
        value={JSON.stringify(
          entries.map((entry) => ({
            studentId: entry.studentId,
            status: entry.status,
            note: entry.note.trim() || undefined,
          })),
        )}
      />

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
        <div>
          <h2 className="text-sm font-semibold">Register · {date}</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            {counts.marked} of {rows.length} learners marked · {rate}% present or late
          </p>
        </div>
        <button
          className="btn btn-secondary text-xs"
          type="button"
          onClick={() =>
            setEntries((current) => current.map((entry) => ({ ...entry, status: "PRESENT" })))
          }
        >
          <CheckCheck className="size-4" aria-hidden /> Mark all present
        </button>
      </div>

      {state.error ? (
        <div
          role="alert"
          className="mx-5 mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
        >
          {state.error}
        </div>
      ) : null}
      {state.saved ? (
        <div className="mx-5 mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          Register saved. You can correct a status and save again.
        </div>
      ) : null}
      {isFuture ? (
        <div className="mx-5 mt-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
          Future dates cannot be marked. Choose today or an earlier date.
        </div>
      ) : null}

      {rows.length === 0 ? (
        <p className="px-5 py-8 text-sm text-slate-500">No active learners in this class.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200">
            <thead className="bg-slate-50">
              <tr>
                <th className="th">Learner</th>
                <th className="th w-40">Status</th>
                <th className="th">Note (optional)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {rows.map((row, index) => {
                const entry = entries[index];
                return (
                  <tr key={row.id}>
                    <td className="td">
                      <span className="font-medium text-slate-900">
                        {row.lastName}, {row.firstName}
                      </span>{" "}
                      <span className="font-mono text-xs text-slate-400">{row.admissionNo}</span>
                    </td>
                    <td className="td">
                      <select
                        className="input"
                        aria-label={`Attendance for ${row.firstName} ${row.lastName}`}
                        value={entry.status}
                        onChange={(event) =>
                          setEntries((current) =>
                            current.map((item, itemIndex) =>
                              itemIndex === index
                                ? { ...item, status: event.target.value as AttendanceStatus }
                                : item,
                            ),
                          )
                        }
                      >
                        {ATTENDANCE_STATUSES.map((status) => (
                          <option key={status} value={status}>
                            {ATTENDANCE_LABELS[status]}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="td">
                      <input
                        className="input"
                        aria-label={`Note for ${row.firstName} ${row.lastName}`}
                        maxLength={200}
                        placeholder="e.g. sick, family emergency"
                        value={entry.note}
                        onChange={(event) =>
                          setEntries((current) =>
                            current.map((item, itemIndex) =>
                              itemIndex === index ? { ...item, note: event.target.value } : item,
                            ),
                          )
                        }
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <div className="flex items-center justify-between gap-3 border-t border-slate-200 px-5 py-4">
        <p className="text-xs text-slate-500">
          Saving again corrects the same day. Changes are recorded in the audit log.
        </p>
        <button
          className="btn btn-primary"
          type="submit"
          disabled={pending || isFuture || rows.length === 0}
        >
          {pending ? "Saving…" : "Save register"}
        </button>
      </div>
    </form>
  );
}
