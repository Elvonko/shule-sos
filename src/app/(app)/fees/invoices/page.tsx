import type { Metadata } from "next";
import Link from "next/link";
import { FilePlus2, Search } from "lucide-react";
import { requireSession } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { listInvoices } from "@/lib/repositories/fees";
import { formatDate, statusStyle, titleCase } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { FeeTabs } from "@/components/fee-tabs";
import { AccessDenied } from "@/components/access-denied";

export const metadata: Metadata = { title: "Invoices" };

const STATUSES = ["ISSUED", "PARTIAL", "PAID", "VOID"];

export default async function InvoicesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string }>;
}) {
  const { tenant, session } = await requireSession();
  if (!can(session.role, "fees:read")) {
    return <AccessDenied permission="fees:read" />;
  }

  const params = await searchParams;
  const q = (params.q ?? "").slice(0, 80);
  const status = STATUSES.includes(params.status ?? "") ? (params.status as string) : "";
  const invoices = await listInvoices(tenant.id, { q, status });
  const canWrite = can(session.role, "fees:write");

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Invoices</h1>
          <p className="mt-1 text-sm text-slate-600">Every bill issued to learners at {tenant.name}.</p>
        </div>
        {canWrite ? (
          <Link className="btn btn-primary" href="/fees/invoices/new">
            <FilePlus2 className="size-4" aria-hidden /> New invoice
          </Link>
        ) : null}
      </div>

      <FeeTabs />

      <form className="card card-pad flex flex-col gap-3 sm:flex-row" method="get">
        <label className="sr-only" htmlFor="q">Search invoices</label>
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" aria-hidden />
          <input
            className="input pl-9"
            id="q"
            name="q"
            defaultValue={q}
            placeholder="Search invoice number, learner or admission number…"
            maxLength={80}
          />
        </div>
        <label className="sr-only" htmlFor="status">Status</label>
        <select className="input sm:max-w-44" id="status" name="status" defaultValue={status}>
          <option value="">All statuses</option>
          {STATUSES.map((value) => (
            <option key={value} value={value}>{titleCase(value)}</option>
          ))}
        </select>
        <button className="btn btn-secondary" type="submit">Filter</button>
      </form>

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200">
            <thead className="bg-slate-50">
              <tr>
                <th className="th">Invoice</th>
                <th className="th">Student</th>
                <th className="th">Year</th>
                <th className="th text-right">Total</th>
                <th className="th text-right">Paid</th>
                <th className="th text-right">Balance</th>
                <th className="th">Status</th>
                <th className="th">Issued</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {invoices.length === 0 ? (
                <tr>
                  <td className="px-4 py-10 text-center text-sm text-slate-500" colSpan={8}>No invoices found.</td>
                </tr>
              ) : (
                invoices.map((invoice) => {
                  const balance = Math.max(0, invoice.totalCents - invoice.paidCents);
                  return (
                    <tr key={invoice.id} className="hover:bg-slate-50">
                      <td className="td">
                        <Link className="font-mono text-xs font-medium text-emerald-800 hover:underline" href={`/fees/invoices/${invoice.id}`}>
                          {invoice.invoiceNo}
                        </Link>
                      </td>
                      <td className="td">
                        <Link className="font-medium text-slate-900 hover:underline" href={`/students/${invoice.student.id}`}>
                          {invoice.student.firstName} {invoice.student.lastName}
                        </Link>
                        <p className="text-xs text-slate-500">{invoice.student.admissionNo}</p>
                      </td>
                      <td className="td">{invoice.academicYear?.name ?? "—"}</td>
                      <td className="td text-right font-mono">{formatMoney(invoice.totalCents, invoice.currency)}</td>
                      <td className="td text-right font-mono text-emerald-700">{formatMoney(invoice.paidCents, invoice.currency)}</td>
                      <td className="td text-right font-mono font-semibold">{formatMoney(balance, invoice.currency)}</td>
                      <td className="td">
                        <span className={["badge", statusStyle(invoice.status)].join(" ")}>{titleCase(invoice.status)}</span>
                      </td>
                      <td className="td text-sm text-slate-500">{formatDate(invoice.createdAt, tenant.timezone)}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
