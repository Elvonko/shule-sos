import { Check, ShieldCheck } from "lucide-react";
import { MockWindow } from "@/components/marketing/ui";

export function FeesPanel() {
  return (
    <MockWindow title="Fees · Example School" badge="Reconciled">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
          <p className="text-[11px] font-medium tracking-wide text-slate-500 uppercase">
            Billed this term
          </p>
          <p className="mt-1 text-xl font-semibold tracking-tight text-slate-900">KES 1,284,000</p>
          <p className="mt-1 text-xs text-slate-500">14 invoices · 3 classes</p>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3">
          <p className="text-[11px] font-medium tracking-wide text-emerald-700 uppercase">
            Collected
          </p>
          <p className="mt-1 text-xl font-semibold tracking-tight text-emerald-900">KES 1,106,500</p>
          <p className="mt-1 text-xs text-emerald-700">86% of billed</p>
        </div>
      </div>

      <div className="mt-3 rounded-xl border border-slate-200 p-3">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-semibold text-slate-900">M-Pesa received</p>
          <span className="badge bg-emerald-100 text-emerald-800">Matched</span>
        </div>
        <p className="mt-2 font-mono text-xs text-slate-500">QGH7X2K9P · KES 18,500</p>
        <p className="mt-1 text-sm font-medium text-slate-800">Amani Wanjiru · Grade 2</p>
        <p className="text-xs text-slate-500">Applied to INV-2026-0041 · balance KES 6,000</p>
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5">
        {["Paybill", "Bank", "Cash", "Pay by link"].map((channel) => (
          <span key={channel} className="badge bg-slate-100 text-slate-600">
            {channel}
          </span>
        ))}
      </div>
    </MockWindow>
  );
}

export function AttendancePanel() {
  const rows = [
    { name: "Amani Wanjiru", status: "Present", tone: "bg-emerald-100 text-emerald-800" },
    { name: "Chebet Kiptoo", status: "Late", tone: "bg-amber-100 text-amber-800" },
    { name: "Nyambura Maina", status: "Present", tone: "bg-emerald-100 text-emerald-800" },
    { name: "Brian Otieno", status: "Excused", tone: "bg-sky-100 text-sky-800" },
  ];

  return (
    <MockWindow title="Attendance · Grade 2" badge="Today">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-slate-500">Tuesday, 10 December 2026</p>
        <p className="text-xs font-semibold text-emerald-700">92% present</p>
      </div>
      <div className="mt-3 divide-y divide-slate-100">
        {rows.map((row) => (
          <div key={row.name} className="flex items-center justify-between gap-3 py-2.5">
            <div className="flex items-center gap-2.5">
              <span className="grid size-7 place-items-center rounded-full bg-slate-100 text-[10px] font-semibold text-slate-600">
                {row.name
                  .split(" ")
                  .map((part) => part[0])
                  .join("")}
              </span>
              <p className="text-sm text-slate-700">{row.name}</p>
            </div>
            <span className={`badge ${row.tone}`}>{row.status}</span>
          </div>
        ))}
      </div>
      <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500">
        One register per class per day. Saving again corrects the day; it never duplicates data.
      </p>
    </MockWindow>
  );
}

export function TimetablePanel() {
  const days = ["Mon", "Tue", "Wed", "Thu", "Fri"];
  const periods = [
    ["Mathematics", "English", "Science", "Mathematics", "English"],
    ["English", "Mathematics", "English", "Kiswahili", "Mathematics"],
    ["Kiswahili", "CRE", "Mathematics", "English", "Creative Arts"],
  ];

  return (
    <MockWindow title="Timetable · Grade 2 · 2026" badge="Clash-free">
      <div className="grid grid-cols-[2.6rem_repeat(5,minmax(0,1fr))] gap-1 text-[10px]">
        <div />
        {days.map((day) => (
          <div key={day} className="pb-1 text-center font-semibold text-slate-500">
            {day}
          </div>
        ))}
        {periods.map((row, rowIndex) => (
          <div key={rowIndex} className="contents">
            <div className="flex items-center font-mono text-[9px] text-slate-400">
              P{rowIndex + 1}
            </div>
            {row.map((subject, columnIndex) => (
              <div
                key={`${rowIndex}-${columnIndex}`}
                className={[
                  "truncate rounded-md px-1.5 py-2 text-center font-medium",
                  rowIndex === 0
                    ? "bg-emerald-50 text-emerald-800"
                    : rowIndex === 1
                      ? "bg-slate-100 text-slate-700"
                      : "bg-slate-50 text-slate-600",
                ].join(" ")}
              >
                {subject}
              </div>
            ))}
          </div>
        ))}
      </div>
      <div className="mt-3 flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2">
        <p className="text-xs text-slate-500">Teacher double-booking</p>
        <span className="badge bg-emerald-100 text-emerald-800">Refused</span>
      </div>
    </MockWindow>
  );
}

export function PortalPanel() {
  return (
    <MockWindow title="Parent portal · Grace W." badge="Secure link">
      <div className="rounded-xl border border-slate-200 p-4">
        <p className="text-xs text-slate-500">Fee balance · Term 2</p>
        <p className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">KES 6,000</p>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100">
          <div className="h-full w-[86%] rounded-full bg-emerald-600" />
        </div>
        <p className="mt-2 text-xs text-slate-500">86% of the term billed has been paid.</p>
        <div className="mt-4 grid gap-2 text-xs">
          <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2">
            <span className="text-slate-600">Attendance · last 14 days</span>
            <span className="font-semibold text-emerald-700">12 of 14 present</span>
          </div>
          <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2">
            <span className="text-slate-600">Class teacher</span>
            <span className="font-semibold text-slate-800">Grace Njeri</span>
          </div>
        </div>
      </div>
      <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3">
        <p className="text-xs font-semibold text-emerald-900">Term 2 closing day</p>
        <p className="mt-1 text-xs leading-relaxed text-emerald-800">
          School closes on 28 November. Report cards will be available on the portal.
        </p>
      </div>
    </MockWindow>
  );
}

export function StudentsPanel() {
  const rows = [
    { admission: "KIA-2026-001", name: "Amani Wanjiru", klass: "Grade 2", status: "Active" },
    { admission: "KIA-2026-002", name: "Chebet Kiptoo", klass: "Grade 2", status: "Active" },
    { admission: "KIA-2026-009", name: "Brian Otieno", klass: "Grade 5", status: "Active" },
  ];

  return (
    <MockWindow title="Learners · Kianda School" badge="16 active">
      <div className="grid grid-cols-[1fr_auto] gap-2 text-[10px] font-semibold tracking-wide text-slate-500 uppercase">
        <span>Learner</span>
        <span>Class</span>
      </div>
      <div className="mt-1 divide-y divide-slate-100">
        {rows.map((row) => (
          <div key={row.admission} className="grid grid-cols-[1fr_auto] items-center gap-2 py-2.5">
            <div>
              <p className="text-sm font-medium text-slate-800">{row.name}</p>
              <p className="font-mono text-[10px] text-slate-400">{row.admission}</p>
            </div>
            <div className="text-right">
              <p className="text-xs font-medium text-slate-700">{row.klass}</p>
              <p className="text-[10px] text-emerald-700">{row.status}</p>
            </div>
          </div>
        ))}
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <div className="rounded-lg bg-slate-50 px-3 py-2">
          <p className="text-[10px] text-slate-500 uppercase">Guardians linked</p>
          <p className="text-sm font-semibold text-slate-800">12</p>
        </div>
        <div className="rounded-lg bg-slate-50 px-3 py-2">
          <p className="text-[10px] text-slate-500 uppercase">Classes</p>
          <p className="text-sm font-semibold text-slate-800">10</p>
        </div>
      </div>
    </MockWindow>
  );
}

export function CapitationPanel() {
  return (
    <MockWindow title="Capitation · Public school" badge="Government">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
          <p className="text-[11px] font-medium tracking-wide text-slate-500 uppercase">Expected</p>
          <p className="mt-1 text-xl font-semibold tracking-tight text-slate-900">KES 2,310,000</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
          <p className="text-[11px] font-medium tracking-wide text-slate-500 uppercase">Received</p>
          <p className="mt-1 text-xl font-semibold tracking-tight text-slate-900">KES 1,540,000</p>
        </div>
      </div>
      <div className="mt-3 space-y-2">
        {[
          { label: "Term 1 tranche", value: "KES 770,000", tone: "text-emerald-700" },
          { label: "Term 2 tranche", value: "KES 770,000", tone: "text-emerald-700" },
          { label: "Term 3 tranche", value: "Outstanding", tone: "text-amber-700" },
        ].map((row) => (
          <div key={row.label} className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2">
            <p className="text-xs text-slate-600">{row.label}</p>
            <p className={`text-xs font-semibold ${row.tone}`}>{row.value}</p>
          </div>
        ))}
      </div>
      <p className="mt-3 text-xs text-slate-500">
        Grant income is tracked separately from parent fees and never touches invoice balances.
      </p>
    </MockWindow>
  );
}

export function SecurityPanel() {
  const items = [
    "Tenant resolved from the host, never the request body",
    "Database-backed sessions, hashed at rest",
    "Role checks on pages and every server action",
    "One audit row for every mutation",
    "Rate limits on login and writes",
    "Nonce-based CSP and hardened headers",
  ];

  return (
    <MockWindow title="Security posture" badge="Verified">
      <div className="mb-4 flex items-center gap-3 rounded-xl bg-slate-900 p-4 text-white">
        <span className="grid size-10 place-items-center rounded-lg bg-emerald-500/15 text-emerald-300">
          <ShieldCheck className="size-5" aria-hidden />
        </span>
        <div>
          <p className="text-sm font-semibold">Isolation at query level</p>
          <p className="text-xs text-slate-400">Every read and write is tenant scoped.</p>
        </div>
      </div>
      <ul className="space-y-2.5">
        {items.map((item) => (
          <li key={item} className="flex gap-2.5 text-xs text-slate-600">
            <Check className="mt-0.5 size-4 shrink-0 text-emerald-600" strokeWidth={3} aria-hidden />
            {item}
          </li>
        ))}
      </ul>
    </MockWindow>
  );
}
