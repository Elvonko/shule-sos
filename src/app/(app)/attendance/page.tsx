import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays, ClipboardCheck } from "lucide-react";
import { requireSession } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { attendanceRate, type AttendanceStatus } from "@/lib/attendance";
import { isValidDateKey, todayKey } from "@/lib/dates";
import {
  getClassRegister,
  listAttendanceClasses,
} from "@/lib/repositories/attendance";
import { AccessDenied } from "@/components/access-denied";
import { AttendanceRegister } from "@/components/attendance-register";
import { saveAttendanceAction } from "./actions";

export const metadata: Metadata = { title: "Attendance" };

function first(value: string | string[] | undefined): string {
  return typeof value === "string" ? value : "";
}

export default async function AttendancePage({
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

  const classes = await listAttendanceClasses(tenant.id);
  const requestedClass = first(params.classId);
  const selected = classes.find((schoolClass) => schoolClass.id === requestedClass) ?? classes[0];
  const register = selected
    ? await getClassRegister(tenant.id, selected.id, date)
    : null;

  const statuses = (register?.rows ?? [])
    .map((row) => row.status)
    .filter((status): status is AttendanceStatus => !!status);
  const counts = {
    marked: statuses.length,
    present: statuses.filter((status) => status === "PRESENT").length,
    late: statuses.filter((status) => status === "LATE").length,
    absent: statuses.filter((status) => status === "ABSENT").length,
    excused: statuses.filter((status) => status === "EXCUSED").length,
  };
  const rate = attendanceRate(counts);
  const canWrite = can(session.role, "attendance:write");

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Attendance</h1>
          <p className="mt-1 text-sm text-slate-600">
            Take the daily register for one class. Saving again corrects the same day.
          </p>
        </div>
        <Link className="btn btn-secondary" href="/attendance/summary">
          <ClipboardCheck className="size-4" aria-hidden /> Daily summary
        </Link>
      </div>

      {classes.length === 0 ? (
        <div className="card card-pad text-sm text-slate-500">
          No classes have been created yet. Add a class and learners first.
        </div>
      ) : (
        <>
          <form
            method="get"
            action="/attendance"
            className="card card-pad flex flex-wrap items-end gap-3"
          >
            <div className="min-w-40">
              <label className="label" htmlFor="classId">Class</label>
              <select className="input" id="classId" name="classId" defaultValue={selected?.id}>
                {classes.map((schoolClass) => (
                  <option key={schoolClass.id} value={schoolClass.id}>
                    {schoolClass.name} ({schoolClass._count.students})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="date">Date</label>
              <input
                className="input"
                id="date"
                name="date"
                type="date"
                defaultValue={date}
                max={today}
              />
            </div>
            <button className="btn btn-primary" type="submit">
              <CalendarDays className="size-4" aria-hidden /> View register
            </button>
          </form>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {[
              ["Enrolled", String(register?.rows.length ?? 0)],
              ["Marked", String(counts.marked)],
              ["Present", String(counts.present + counts.late)],
              ["Absent", String(counts.absent)],
              ["Present rate", `${rate}%`],
            ].map(([label, value]) => (
              <div key={label} className="card card-pad">
                <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">{label}</p>
                <p className="mt-1 text-2xl font-semibold tracking-tight">{value}</p>
              </div>
            ))}
          </div>

          {register ? (
            <AttendanceRegister
              key={`${register.id}:${date}`}
              action={saveAttendanceAction}
              schoolClassId={register.id}
              date={date}
              rows={register.rows}
              canWrite={canWrite}
              isFuture={isFuture}
            />
          ) : null}
        </>
      )}
    </div>
  );
}
