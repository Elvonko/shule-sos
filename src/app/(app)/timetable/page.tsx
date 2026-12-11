import type { Metadata } from "next";
import { BookOpen, CalendarClock, Clock, GraduationCap } from "lucide-react";
import { requireSession } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { AccessDenied } from "@/components/access-denied";
import { SubjectForm } from "@/components/subject-form";
import { TimetableBoard } from "@/components/timetable-board";
import { TimetablePeriodForm } from "@/components/timetable-period-form";
import { TimetableSlotForm } from "@/components/timetable-slot-form";
import {
  getClassTimetable,
  getTeacherTimetable,
  listTimetableClasses,
  listTimetablePeriods,
  listTimetableSubjects,
  listTimetableTeachers,
  listTimetableYears,
} from "@/lib/repositories/timetable";
import {
  deleteSlotAction,
  savePeriodAction,
  saveSlotAction,
  saveSubjectAction,
} from "./actions";

export const metadata: Metadata = { title: "Timetable" };

function first(value: string | string[] | undefined): string {
  return typeof value === "string" ? value : "";
}

export default async function TimetablePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { tenant, session } = await requireSession();
  if (!can(session.role, "timetable:read")) {
    return <AccessDenied permission="timetable:read" />;
  }

  const canWrite = can(session.role, "timetable:write");
  const [years, classes, subjects, periods, teachers] = await Promise.all([
    listTimetableYears(tenant.id),
    listTimetableClasses(tenant.id),
    listTimetableSubjects(tenant.id),
    listTimetablePeriods(tenant.id),
    listTimetableTeachers(tenant.id),
  ]);

  const params = await searchParams;
  const requested = first(params.view);

  let mode: "class" | "teacher" = "class";
  let selectedId = "";

  if (requested.startsWith("teacher:")) {
    mode = "teacher";
    selectedId = requested.slice("teacher:".length);
  } else if (requested.startsWith("class:")) {
    mode = "class";
    selectedId = requested.slice("class:".length);
  } else if (session.role === "TEACHER" && teachers.some((teacher) => teacher.id === session.user.id)) {
    // Teachers land on their own timetable first.
    mode = "teacher";
    selectedId = session.user.id;
  }

  if (mode === "class" && !classes.some((schoolClass) => schoolClass.id === selectedId)) {
    selectedId = classes[0]?.id ?? "";
  }
  if (mode === "teacher" && !teachers.some((teacher) => teacher.id === selectedId)) {
    selectedId = teachers[0]?.id ?? "";
  }

  const requestedYearId = first(params.year);
  const academicYear =
    years.find((year) => year.id === requestedYearId) ??
    years.find((year) => year.isCurrent) ??
    years[0] ??
    null;

  const classView =
    academicYear && mode === "class" && selectedId
      ? await getClassTimetable(tenant.id, selectedId, academicYear.id)
      : null;
  const teacherView =
    academicYear && mode === "teacher" && selectedId
      ? await getTeacherTimetable(tenant.id, selectedId, academicYear.id)
      : null;

  const board = classView ?? teacherView;
  const boardTitle = classView
    ? classView.schoolClass.name
    : teacherView
      ? `${teacherView.teacher.firstName} ${teacherView.teacher.lastName}`
      : null;
  const boardKind = classView
    ? "Class timetable — each lesson shows the teacher."
    : "Teacher timetable — each lesson shows the class.";

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Timetable</h1>
        <p className="mt-1 text-sm text-slate-600">
          Build each academic year&apos;s weekly timetable by class or review a teacher&apos;s week.
          Clashes are refused for both classes and teachers.
        </p>
      </div>

      {years.length === 0 ? (
        <div className="card card-pad text-sm text-slate-500">
          No academic year has been set up yet. Create an academic year before building a timetable.
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: "Academic year", value: academicYear?.name ?? "—", icon: GraduationCap },
            { label: "Subjects", value: subjects.length, icon: BookOpen },
            { label: "Periods", value: periods.length, icon: Clock },
            { label: "Lessons in view", value: board?.slots.length ?? 0, icon: CalendarClock },
          ].map((card) => (
            <div key={card.label} className="card card-pad">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">{card.label}</p>
                <card.icon className="size-4 text-slate-400" aria-hidden />
              </div>
              <p className="mt-2 text-2xl font-semibold tracking-tight">{card.value}</p>
            </div>
          ))}
        </div>
      )}

      {years.length === 0 ? null : classes.length === 0 ? (
        <div className="card card-pad text-sm text-slate-500">
          No classes have been created yet. Add a class and learners first, then build its timetable.
        </div>
      ) : (
        <>
          <form method="get" action="/timetable" className="card card-pad flex flex-wrap items-end gap-3">
            <div className="min-w-52">
              <label className="label" htmlFor="year">Academic year</label>
              <select className="input" id="year" name="year" defaultValue={academicYear?.id ?? ""}>
                {years.map((year) => (
                  <option key={year.id} value={year.id}>
                    {year.name}
                    {year.isCurrent ? " (current)" : ""}
                  </option>
                ))}
              </select>
            </div>
            <div className="min-w-56">
              <label className="label" htmlFor="view">View</label>
              <select
                className="input"
                id="view"
                name="view"
                defaultValue={selectedId ? `${mode}:${selectedId}` : ""}
              >
                <optgroup label="Classes">
                  {classes.map((schoolClass) => (
                    <option key={schoolClass.id} value={`class:${schoolClass.id}`}>
                      {schoolClass.name}
                    </option>
                  ))}
                </optgroup>
                {teachers.length > 0 ? (
                  <optgroup label="Teachers">
                    {teachers.map((teacher) => (
                      <option key={teacher.id} value={`teacher:${teacher.id}`}>
                        {teacher.firstName} {teacher.lastName}
                      </option>
                    ))}
                  </optgroup>
                ) : null}
              </select>
            </div>
            <button className="btn btn-primary" type="submit">
              <CalendarClock className="size-4" aria-hidden /> Show timetable
            </button>
          </form>

          <section className="card overflow-hidden">
            <div className="border-b border-slate-200 px-5 py-4">
              <h2 className="text-sm font-semibold">
                {boardTitle ? `${boardTitle} — weekly timetable` : "Weekly timetable"}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                {academicYear ? `${academicYear.name} · ` : ""}
                {boardKind}
              </p>
            </div>

            {periods.length === 0 ? (
              <p className="px-5 py-8 text-sm text-slate-500">
                Add at least one period below before placing lessons.
              </p>
            ) : board && board.slots.length === 0 ? (
              <p className="px-5 py-8 text-sm text-slate-500">
                No lessons have been placed for this {classView ? "class" : "teacher"} in{" "}
                {academicYear?.name ?? "this academic year"} yet.
              </p>
            ) : board ? (
              <TimetableBoard
                periods={periods}
                slots={board.slots}
                canDelete={canWrite}
                deleteAction={deleteSlotAction}
              />
            ) : null}
          </section>

          {canWrite ? (
            <>
              <section className="card card-pad">
                <div className="mb-4">
                  <h2 className="text-sm font-semibold">Add a lesson</h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Class and teacher clashes are checked before the lesson is saved.
                  </p>
                </div>
                <TimetableSlotForm
                  action={saveSlotAction}
                  years={years}
                  classes={classes}
                  subjects={subjects}
                  periods={periods}
                  teachers={teachers}
                  defaultAcademicYearId={academicYear?.id}
                  defaultClassId={classView?.schoolClass.id ?? classes[0]?.id}
                />
              </section>

              <div className="grid gap-5 lg:grid-cols-2">
                <section className="card card-pad">
                  <div className="mb-4">
                    <h2 className="text-sm font-semibold">Subjects</h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {subjects.length === 0
                        ? "Add a subject before placing lessons."
                        : `${subjects.length} subject${subjects.length === 1 ? "" : "s"} configured.`}
                    </p>
                  </div>
                  {subjects.length > 0 ? (
                    <div className="mb-4 flex flex-wrap gap-2">
                      {subjects.map((subject) => (
                        <span key={subject.id} className="badge bg-slate-100 text-slate-700">
                          {subject.name}
                          {subject.code ? <span className="ml-1 font-mono text-slate-500">{subject.code}</span> : null}
                        </span>
                      ))}
                    </div>
                  ) : null}
                  <SubjectForm action={saveSubjectAction} />
                </section>

                <section className="card card-pad">
                  <div className="mb-4">
                    <h2 className="text-sm font-semibold">Periods</h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {periods.length === 0
                        ? "Add the school day periods."
                        : `${periods.length} period${periods.length === 1 ? "" : "s"} configured.`}
                    </p>
                  </div>
                  {periods.length > 0 ? (
                    <div className="mb-4 flex flex-wrap gap-2">
                      {periods.map((period) => (
                        <span key={period.id} className="badge bg-slate-100 text-slate-700">
                          {period.name}
                          <span className="ml-1 font-mono text-slate-500">
                            {period.startLabel}–{period.endLabel}
                          </span>
                        </span>
                      ))}
                    </div>
                  ) : null}
                  <TimetablePeriodForm action={savePeriodAction} />
                </section>
              </div>
            </>
          ) : (
            <div className="card card-pad text-sm text-slate-500">
              You can view timetables. A school administrator manages subjects, periods and lessons.
            </div>
          )}
        </>
      )}
    </div>
  );
}
