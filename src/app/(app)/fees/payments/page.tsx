import type { Metadata } from "next";
import Link from "next/link";
import { CreditCard, Search } from "lucide-react";
import { requireSession } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { listPayments } from "@/lib/repositories/fees";
import { formatDateTime, titleCase } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { FeeTabs } from "@/components/fee-tabs";
import { AccessDenied } from "@/components/access-denied";

export const metadata: Metadata = { title: "Payments" };

export default async function PaymentsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { tenant, session } = await requireSession();
  if (!can(session.role, "fees:read")) {
    return <AccessDenied permission="fees:read" />;
  }

  const params = await searchParams;
  const q = (params.q ?? "").slice(0, 80);
  const payments = await listPayments(tenant.id, q);
  const canTakePayments = can(session.role, "payments:write");

  const total = payments.reduce((sum, payment) => sum + payment.amountCents, 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Payments</h1>
          <p className="mt-1 text-sm text-slate-600">Receipts recorded at {tenant.name}.</p>
        </div>
        {canTakePayments ? (
          <Link className="btn btn-primary" href="/fees/payments/new">
            <CreditCard className="size-4" aria-hidden /> Record payment
          </Link>
        ) : null}
      </div>

      <FeeTabs />

      <form className="card card-pad flex flex-col gap-3 sm:flex-row" method="get">
        <label className="sr-only" htmlFor="q">Search payments</label>
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" aria-hidden />
          <input
            className="input pl-9"
            id="q"
            name="q"
            defaultValue={q}
            placeholder="Search receipt, reference, learner or admission number…"
            maxLength={80}
          />
        </div>
        <button className="btn btn-secondary" type="submit">Search</button>
      </form>

      <div className="card overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <h2 className="text-sm font-semibold">{payments.length} receipt{payments.length === 1 ? "" : "s"}</h2>
          <p className="text-sm text-slate-500">
            Listed total <span className="font-mono font-semibold text-slate-800">{formatMoney(total, tenant.currency)}</span>
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200">
            <thead className="bg-slate-50">
              <tr>
                <th className="th">Receipt</th>
                <th className="th">Student</th>
                <th className="th">Invoice</th>
                <th className="th">Method</th>
                <th className="th">Reference</th>
                <th className="th">Received by</th>
                <th className="th">When</th>
                <th className="th text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {payments.length === 0 ? (
                <tr>
                  <td className="px-4 py-10 text-center text-sm text-slate-500" colSpan={8}>No payments recorded yet.</td>
                </tr>
              ) : (
                payments.map((payment) => (
                  <tr key={payment.id} className="hover:bg-slate-50">
                    <td className="td font-mono text-xs">{payment.receiptNo}</td>
                    <td className="td">
                      <Link className="font-medium text-slate-900 hover:underline" href={`/fees/students/${payment.student.id}`}>
                        {payment.student.firstName} {payment.student.lastName}
                      </Link>
                      <p className="text-xs text-slate-500">{payment.student.admissionNo}</p>
                    </td>
                    <td className="td">
                      {payment.invoice ? (
                        <Link className="font-mono text-xs text-emerald-800 hover:underline" href={`/fees/invoices/${payment.invoice.id}`}>
                          {payment.invoice.invoiceNo}
                        </Link>
                      ) : (
                        <span className="text-xs text-slate-400">Credit</span>
                      )}
                    </td>
                    <td className="td">{titleCase(payment.method.toLowerCase())}</td>
                    <td className="td font-mono text-xs">{payment.reference ?? "—"}</td>
                    <td className="td text-sm">
                      {payment.receivedBy ? `${payment.receivedBy.firstName} ${payment.receivedBy.lastName}` : "—"}
                    </td>
                    <td className="td text-sm text-slate-500">{formatDateTime(payment.paidAt, tenant.timezone)}</td>
                    <td className="td text-right font-mono font-semibold text-emerald-700">
                      {formatMoney(payment.amountCents, payment.currency)}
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
