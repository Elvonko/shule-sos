"use client";

import { useActionState } from "react";
import { TIMETABLE_DAYS, TIMETABLE_DAY_LABELS } from "@/lib/timetable";
import { EMPTY_FORM_STATE, type FormState } from "@/lib/forms";

type ClassRef = { id: string; name: string };
type YearRef = { id: string; name: string; isCurrent: boolean };
type SubjectRef = { id: string; name: string; code: string | null };
type PeriodRef = { id: string; name: string; startLabel: string; endLabel: string };
type TeacherRef = { id: string; firstName: string; lastName: string };

export function TimetableSlotForm({
  action,
  years,
  classes,
  subjects,
  periods,
  teachers,
  defaultAcademicYearId,
  defaultClassId,
}: {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  years: YearRef[];
  classes: ClassRef[];
  subjects: SubjectRef[];
  periods: PeriodRef[];
  teachers: TeacherRef[];
  defaultAcademicYearId?: string;
  defaultClassId?: string;
}) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(
    action,
    EMPTY_FORM_STATE,
  );
  const error = (name: string) => state.fieldErrors?.[name]?.[0];

  return (
    <form action={formAction} className="space-y-4" noValidate>
      {state.error ? (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {state.error}
        </div>
      ) : null}
      {state.saved ? (
        <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          Lesson saved.
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div>
          <label className="label" htmlFor="slot-year">Academic year</label>
          <select
            className="input"
            id="slot-year"
            name="academicYearId"
            required
            defaultValue={defaultAcademicYearId ?? years[0]?.id ?? ""}
          >
            <option value="">Choose a year</option>
            {years.map((year) => (
              <option key={year.id} value={year.id}>
                {year.name}
                {year.isCurrent ? " (current)" : ""}
              </option>
            ))}
          </select>
          {error("academicYearId") ? <p className="field-error">{error("academicYearId")}</p> : null}
        </div>
        <div>
          <label className="label" htmlFor="slot-class">Class</label>
          <select className="input" id="slot-class" name="schoolClassId" required defaultValue={defaultClassId ?? ""}>
            <option value="">Choose a class</option>
            {classes.map((schoolClass) => (
              <option key={schoolClass.id} value={schoolClass.id}>{schoolClass.name}</option>
            ))}
          </select>
          {error("schoolClassId") ? <p className="field-error">{error("schoolClassId")}</p> : null}
        </div>
        <div>
          <label className="label" htmlFor="slot-day">Day</label>
          <select className="input" id="slot-day" name="dayOfWeek" required defaultValue="1">
            {TIMETABLE_DAYS.map((day) => (
              <option key={day} value={day}>{TIMETABLE_DAY_LABELS[day]}</option>
            ))}
          </select>
          {error("dayOfWeek") ? <p className="field-error">{error("dayOfWeek")}</p> : null}
        </div>
        <div>
          <label className="label" htmlFor="slot-period">Period</label>
          <select className="input" id="slot-period" name="timetablePeriodId" required defaultValue={periods[0]?.id ?? ""}>
            <option value="">Choose a period</option>
            {periods.map((period) => (
              <option key={period.id} value={period.id}>
                {period.name} ({period.startLabel}–{period.endLabel})
              </option>
            ))}
          </select>
          {error("timetablePeriodId") ? <p className="field-error">{error("timetablePeriodId")}</p> : null}
        </div>
        <div>
          <label className="label" htmlFor="slot-subject">Subject</label>
          <select className="input" id="slot-subject" name="subjectId" required defaultValue={subjects[0]?.id ?? ""}>
            <option value="">Choose a subject</option>
            {subjects.map((subject) => (
              <option key={subject.id} value={subject.id}>
                {subject.name}{subject.code ? ` (${subject.code})` : ""}
              </option>
            ))}
          </select>
          {error("subjectId") ? <p className="field-error">{error("subjectId")}</p> : null}
        </div>
        <div>
          <label className="label" htmlFor="slot-teacher">Teacher (optional)</label>
          <select className="input" id="slot-teacher" name="teacherUserId" defaultValue="">
            <option value="">Unassigned</option>
            {teachers.map((teacher) => (
              <option key={teacher.id} value={teacher.id}>
                {teacher.firstName} {teacher.lastName}
              </option>
            ))}
          </select>
          {error("teacherUserId") ? <p className="field-error">{error("teacherUserId")}</p> : null}
        </div>
        <div>
          <label className="label" htmlFor="slot-room">Room (optional)</label>
          <input className="input" id="slot-room" name="room" maxLength={30} placeholder="Room 4" />
          {error("room") ? <p className="field-error">{error("room")}</p> : null}
        </div>
      </div>
      <p className="hint">
        A class can only have one lesson per period, and a teacher cannot be in two classes at once.
      </p>

      <button className="btn btn-primary" type="submit" disabled={pending}>
        {pending ? "Saving…" : "Add lesson"}
      </button>
    </form>
  );
}
