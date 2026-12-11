import type { Metadata } from "next";
import Link from "next/link";
import { Plus, Search } from "lucide-react";
import { requireSession } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { listGuardians } from "@/lib/repositories/guardians";

export const metadata: Metadata = { title: "Guardians" };

export default async function GuardiansPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; saved?: string }>;
}) {
  const { tenant, session } = await requireSession();
  const params = await searchParams;
  const q = (params.q ?? "").slice(0, 80);
  const guardians = await listGuardians(tenant.id, q);
  const canWrite = can(session.role, "guardians:write");

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Guardians</h1>
          <p className="mt-1 text-sm text-slate-600">
            Parents and sponsors linked to learners at {tenant.name}.
          </p>
        </div>
        {canWrite ? (
          <Link className="btn btn-primary" href="/guardians/new">
            <Plus className="size-4" aria-hidden /> Add guardian
          </Link>
        ) : null}
      </div>

      {params.saved ? (
        <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          Guardian created.
        </div>
      ) : null}

      <form className="card card-pad flex flex-col gap-3 sm:flex-row" method="get">
        <label className="sr-only" htmlFor="q">Search guardians</label>
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" aria-hidden />
          <input
            className="input pl-9"
            id="q"
            name="q"
            defaultValue={q}
            placeholder="Search by name, phone or email…"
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
                <th className="th">Guardian</th>
                <th className="th">Phone</th>
                <th className="th">Email</th>
                <th className="th">Learners</th>
                <th className="th">Occupation</th>
                <th className="th">Portal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {guardians.length === 0 ? (
                <tr>
                  <td className="px-4 py-10 text-center text-sm text-slate-500" colSpan={6}>No guardians found.</td>
                </tr>
              ) : (
                guardians.map((guardian) => (
                  <tr key={guardian.id} className="hover:bg-slate-50">
                    <td className="td font-medium text-slate-900">
                      {can(session.role, "portal:manage") ? (
                        <Link className="hover:underline" href={`/guardians/${guardian.id}`}>
                          {guardian.firstName} {guardian.lastName}
                        </Link>
                      ) : (
                        <>{guardian.firstName} {guardian.lastName}</>
                      )}
                    </td>
                    <td className="td font-mono text-xs">{guardian.phone}</td>
                    <td className="td">{guardian.email ?? "—"}</td>
                    <td className="td">
                      {guardian.students.length === 0 ? (
                        <span className="text-slate-400">None linked</span>
                      ) : (
                        <ul className="space-y-1">
                          {guardian.students.map((link) => (
                            <li key={link.student.id}>
                              <Link className="text-emerald-800 hover:underline" href={`/students/${link.student.id}`}>
                                {link.student.firstName} {link.student.lastName}
                              </Link>
                              <span className="ml-1 text-xs text-slate-500">({link.student.admissionNo})</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </td>
                    <td className="td">{guardian.occupation ?? "—"}</td>
                    <td className="td">
                      {can(session.role, "portal:manage") ? (
                        guardian.userId ? (
                          <Link className="text-emerald-800 hover:underline" href={`/guardians/${guardian.id}`}>
                            Active
                          </Link>
                        ) : (
                          <Link className="text-slate-600 hover:underline" href={`/guardians/${guardian.id}`}>
                            Invite
                          </Link>
                        )
                      ) : (
                        <span className="text-slate-400">{guardian.userId ? "Active" : "—"}</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
