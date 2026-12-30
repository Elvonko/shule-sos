import type { Metadata } from "next";
import Link from "next/link";
import { Plus, Search } from "lucide-react";
import { requireSession } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { listStudents } from "@/lib/repositories/students";
import { studentListQuery } from "@/lib/validators";
import { statusStyle, titleCase } from "@/lib/format";
import { StudentCsvImport } from "@/components/student-csv-import";

export const metadata: Metadata = { title: "Students" };

export default async function StudentsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string }>;
}) {
  const { tenant, session } = await requireSession();
  const query = studentListQuery.safeParse(await searchParams);
  const q = query.success ? query.data.q : "";
  const page = query.success ? query.data.page : 1;
  const { rows, total, pages } = await listStudents(tenant.id, { q, page });
  const canWrite = can(session.role, "students:write");

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Students</h1>
          <p className="mt-1 text-sm text-slate-600">
            {total} learner{total === 1 ? "" : "s"} in {tenant.name}.
          </p>
        </div>
        {canWrite ? (
          <Link className="btn btn-primary" href="/students/new">
            <Plus className="size-4" aria-hidden />
            Add student
          </Link>
        ) : null}
      </div>

      {canWrite ? <StudentCsvImport /> : null}

      <form className="card card-pad flex flex-col gap-3 sm:flex-row" method="get">
        <label className="sr-only" htmlFor="q">Search students</label>
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" aria-hidden />
          <input
            className="input pl-9"
            id="q"
            name="q"
            defaultValue={q}
            placeholder="Search by name, admission number or guardian…"
            maxLength={80}
          />
        </div>
        <button className="btn btn-secondary" type="submit">Search</button>
      </form>

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200">
            <thead className="bg-slate-50">
              <tr>
                <th className="th">Learner</th>
                <th className="th">Admission no.</th>
                <th className="th">Class</th>
                <th className="th">Guardians</th>
                <th className="th">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {rows.length === 0 ? (
                <tr>
                  <td className="px-4 py-10 text-center text-sm text-slate-500" colSpan={5}>
                    No students found.
                  </td>
                </tr>
              ) : (
                rows.map((student) => (
                  <tr key={student.id} className="hover:bg-slate-50">
                    <td className="td">
                      <Link className="font-medium text-slate-900 hover:underline" href={`/students/${student.id}`}>
                        {student.firstName} {student.lastName}
                      </Link>
                      <p className="text-xs text-slate-500">{titleCase(student.gender.toLowerCase())}</p>
                    </td>
                    <td className="td font-mono text-xs">{student.admissionNo}</td>
                    <td className="td">{student.schoolClass?.name ?? "—"}</td>
                    <td className="td">{student._count.guardians}</td>
                    <td className="td">
                      <span className={["badge", statusStyle(student.status)].join(" ")}>
                        {titleCase(student.status)}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {pages > 1 ? (
          <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-sm text-slate-600">
            <span>Page {page} of {pages}</span>
            <div className="flex gap-2">
              {page > 1 ? <Link className="btn btn-secondary" href={`/students?q=${encodeURIComponent(q)}&page=${page - 1}`}>Previous</Link> : null}
              {page < pages ? <Link className="btn btn-secondary" href={`/students?q=${encodeURIComponent(q)}&page=${page + 1}`}>Next</Link> : null}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
