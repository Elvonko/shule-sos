import type { Metadata } from "next";
import { requireSession } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { listAudit } from "@/lib/repositories/overview";
import { formatDateTime } from "@/lib/format";
import { AccessDenied } from "@/components/access-denied";

export const metadata: Metadata = { title: "Audit log" };

export default async function AuditPage() {
  const { tenant, session } = await requireSession();
  if (!can(session.role, "audit:read")) {
    return <AccessDenied permission="audit:read" />;
  }

  const entries = await listAudit(tenant.id, 100);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Audit log</h1>
        <p className="mt-1 text-sm text-slate-600">
          The last {entries.length} events for {tenant.name}. Entries are append-only from the app.
        </p>
      </div>

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200">
            <thead className="bg-slate-50">
              <tr>
                <th className="th">When</th>
                <th className="th">Actor</th>
                <th className="th">Action</th>
                <th className="th">Summary</th>
                <th className="th">Entity</th>
                <th className="th">IP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {entries.length === 0 ? (
                <tr>
                  <td className="px-4 py-10 text-center text-sm text-slate-500" colSpan={6}>No events yet.</td>
                </tr>
              ) : (
                entries.map((entry) => (
                  <tr key={entry.id} className="align-top">
                    <td className="td font-mono text-xs whitespace-nowrap">{formatDateTime(entry.createdAt, tenant.timezone)}</td>
                    <td className="td whitespace-nowrap">
                      {entry.actor ? (
                        <>
                          <span className="block">{entry.actor.firstName} {entry.actor.lastName}</span>
                          <span className="text-xs text-slate-500">{entry.actor.email}</span>
                        </>
                      ) : (
                        <span className="text-slate-500">System</span>
                      )}
                    </td>
                    <td className="td"><span className="badge bg-slate-100 font-mono text-slate-700">{entry.action}</span></td>
                    <td className="td">{entry.summary}</td>
                    <td className="td text-xs text-slate-500">
                      {entry.entityType}{entry.entityId ? ` · ${entry.entityId.slice(0, 8)}` : ""}
                    </td>
                    <td className="td font-mono text-xs">{entry.ip ?? "—"}</td>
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
