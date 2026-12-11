import type { Metadata } from "next";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  CreditCard,
  FilePlus2,
  Plus,
  Receipt,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { requireSession } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { getFeeSummary } from "@/lib/repositories/fees";
import { formatDate, titleCase } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { FeeTabs } from "@/components/fee-tabs";
import { AccessDenied } from "@/components/access-denied";

export const metadata: Metadata = { title: "Fees" };

export default async function FeesOverviewPage() {
  const { tenant, session } = await requireSession();
  if (!can(session.role, "fees:read")) {
    return <AccessDenied permission="fees:read" />;
  }

  const summary = await getFeeSummary(tenant.id);
  const canWrite = can(session.role, "fees:write");
  const canTakePayments = can(session.role, "payments:write");
  const rate = summary.invoicedCents
    ? Math.round((summary.collectedCents / summary.invoicedCents) * 100)
    : 0;

  const cards = [
    {
      label: "Invoiced",
      value: formatMoney(summary.invoicedCents, tenant.currency),
      hint: `${summary.invoiceCount} invoice${summary.invoiceCount === 1 ? "" : "s"}`,
      icon: Receipt,
    },
    {
      label: "Collected",
      value: formatMoney(summary.collectedCents, tenant.currency),
      hint: `${summary.paymentCount} payment${summary.paymentCount === 1 ? "" : "s"}`,
      icon: TrendingUp,
    },
    {
      label: "Outstanding",
      value: formatMoney(summary.outstandingCents, tenant.currency),
      hint: `${summary.openInvoiceCount} open balance${summary.openInvoiceCount === 1 ? "" : "s"}`,
      icon: AlertCircle,
    },
    {
      label: "Collection rate",
      value: `${rate}%`,
      hint: rate >= 80 ? "On target" : "Follow up with guardians",
      icon: Wallet,
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Fees</h1>
          <p className="mt-1 text-sm text-slate-600">
            Billing and collections for {tenant.name}.
          </p>
        </div>
        {canWrite ? (
          <div className="flex flex-wrap gap-2">
            <Link className="btn btn-secondary" href="/fees/items">
              <Plus className="size-4" aria-hidden /> Fee item
            </Link>
            <Link className="btn btn-primary" href="/fees/invoices/new">
              <FilePlus2 className="size-4" aria-hidden /> Issue invoice
            </Link>
          </div>
        ) : null}
      </div>

      <FeeTabs />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className="card card-pad">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-500">{card.label}</p>
                  <p className="mt-2 truncate text-2xl font-semibold tracking-tight">{card.value}</p>
                  <p className="mt-1 text-xs text-slate-500">{card.hint}</p>
                </div>
                <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-emerald-50 text-emerald-700">
                  <Icon className="size-5" aria-hidden />
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {summary.feeItemCount === 0 ? (
        <div className="card card-pad border-dashed">
          <h2 className="text-sm font-semibold">Start with your fee structure</h2>
          <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-sm text-slate-600">
            <li>Add fee items (tuition, lunch, transport…) with an amount and scope.</li>
            <li>Issue an invoice to a learner by ticking the fee items that apply.</li>
            <li>Record cash, M-Pesa or bank payments against the invoice.</li>
          </ol>
          {canWrite ? (
            <Link className="btn btn-primary mt-4" href="/fees/items">
              Add your first fee item <ArrowRight className="size-4" aria-hidden />
            </Link>
          ) : null}
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <h2 className="text-sm font-semibold">Largest open balances</h2>
            <Link className="text-sm font-medium text-emerald-800 hover:underline" href="/fees/invoices?status=ISSUED">
              View invoices
            </Link>
          </div>
          {summary.outstandingInvoices.length === 0 ? (
            <p className="px-5 py-8 text-sm text-slate-500">No open balances.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {summary.outstandingInvoices.map((invoice) => (
                <li key={invoice.id}>
                  <Link className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-slate-50" href={`/fees/invoices/${invoice.id}`}>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium text-slate-900">
                        {invoice.student.firstName} {invoice.student.lastName}
                      </span>
                      <span className="block text-xs text-slate-500">
                        {invoice.invoiceNo} · {invoice.student.admissionNo}
                      </span>
                    </span>
                    <span className="text-right">
                      <span className="block font-mono text-sm font-semibold text-slate-900">
                        {formatMoney(invoice.balanceCents, invoice.currency)}
                      </span>
                      <span className="block text-xs text-slate-500">of {formatMoney(invoice.totalCents, invoice.currency)}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              <CreditCard className="size-4 text-slate-400" aria-hidden /> Recent payments
            </h2>
            <Link className="text-sm font-medium text-emerald-800 hover:underline" href="/fees/payments">
              All payments
            </Link>
          </div>
          {summary.recentPayments.length === 0 ? (
            <p className="px-5 py-8 text-sm text-slate-500">No payments recorded yet.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {summary.recentPayments.map((payment) => (
                <li key={payment.id} className="flex items-center justify-between gap-3 px-5 py-3">
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium text-slate-900">
                      {payment.student.firstName} {payment.student.lastName}
                    </span>
                    <span className="block text-xs text-slate-500">
                      {payment.receiptNo} · {titleCase(payment.method.toLowerCase())}
                      {payment.reference ? ` · ${payment.reference}` : ""} · {formatDate(payment.paidAt, tenant.timezone)}
                    </span>
                  </span>
                  <span className="font-mono text-sm font-semibold text-emerald-700">
                    {formatMoney(payment.amountCents, payment.currency)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {canTakePayments ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-5 py-4">
          <div>
            <p className="text-sm font-semibold text-emerald-900">Received money?</p>
            <p className="text-sm text-emerald-800">Record it against a learner and invoice so balances stay accurate.</p>
          </div>
          <Link className="btn btn-primary" href="/fees/payments/new">
            Record payment <ArrowRight className="size-4" aria-hidden />
          </Link>
        </div>
      ) : null}

      <p className="text-xs text-slate-500">
        {summary.activeFeeItemCount} active fee item{summary.activeFeeItemCount === 1 ? "" : "s"} ·{" "}
        {summary.outstandingInvoices.length} open invoice{summary.outstandingInvoices.length === 1 ? "" : "s"} shown ·
        every change is audited.
      </p>
    </div>
  );
}
