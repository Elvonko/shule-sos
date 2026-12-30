import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { CheckCircle2, Clock, RefreshCw, XCircle } from "lucide-react";
import { requireSession } from "@/lib/auth";
import { can } from "@/lib/rbac";
import {
  getMpesaSummary,
  listMpesaTransactions,
  listOpenInvoices,
  listStudentOptions,
} from "@/lib/repositories/fees";
import { formatDateTime } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { FeeTabs } from "@/components/fee-tabs";
import { AccessDenied } from "@/components/access-denied";
import { MpesaReviewCard } from "./mpesa-review-card";
import { MpesaStkForm } from "./mpesa-stk-form";
import { MpesaReverseForm } from "./mpesa-reverse-form";

export const metadata: Metadata = { title: "M-Pesa reconciliation" };

function normalise(value: string): string {
  return value.replace(/\s+/g, "").toUpperCase();
}

export default async function ReconciliationPage() {
  const { tenant, session } = await requireSession();
  if (!can(session.role, "fees:read")) {
    return <AccessDenied permission="fees:read" />;
  }

  const canReconcile = can(session.role, "payments:write");
  const [summary, unmatched, matched, ignored, students, openInvoices] = await Promise.all([
    getMpesaSummary(tenant.id),
    listMpesaTransactions(tenant.id, "UNMATCHED"),
    listMpesaTransactions(tenant.id, "MATCHED", 10),
    listMpesaTransactions(tenant.id, "IGNORED", 10),
    canReconcile ? listStudentOptions(tenant.id) : Promise.resolve([]),
    canReconcile ? listOpenInvoices(tenant.id) : Promise.resolve([]),
  ]);

  const requestHeaders = await headers();
  const host = requestHeaders.get("host") ?? "localhost:3000";
  const proto =
    requestHeaders.get("x-forwarded-proto") ??
    (process.env.NODE_ENV === "production" ? "https" : "http");
  const callbackUrl = `${proto}://${host}/api/mpesa/callback`;

  const invoiceOptions = openInvoices.map((invoice) => ({
    id: invoice.id,
    invoiceNo: invoice.invoiceNo,
    totalCents: invoice.totalCents,
    paidCents: invoice.paidCents,
    studentId: invoice.student.id,
  }));

  const cards = [
    {
      label: "Needs review",
      value: String(summary.unmatched.count),
      hint: formatMoney(summary.unmatched.cents, tenant.currency),
      icon: Clock,
      tone: "bg-amber-50 text-amber-700",
    },
    {
      label: "Matched",
      value: String(summary.matched.count),
      hint: formatMoney(summary.matched.cents, tenant.currency),
      icon: CheckCircle2,
      tone: "bg-emerald-50 text-emerald-700",
    },
    {
      label: "Ignored",
      value: String(summary.ignored.count),
      hint: formatMoney(summary.ignored.cents, tenant.currency),
      icon: XCircle,
      tone: "bg-slate-100 text-slate-600",
    },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">M-Pesa reconciliation</h1>
        <p className="mt-1 text-sm text-slate-600">
          Receipts arrive by callback, are matched to a learner, and only then reduce an invoice.
        </p>
      </div>

      <FeeTabs />

      <div className="grid gap-4 sm:grid-cols-3">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className="card card-pad">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-slate-500">{card.label}</p>
                  <p className="mt-2 text-2xl font-semibold tracking-tight">{card.value}</p>
                  <p className="mt-1 font-mono text-xs text-slate-500">{card.hint}</p>
                </div>
                <span className={`grid size-10 place-items-center rounded-lg ${card.tone}`}>
                  <Icon className="size-5" aria-hidden />
                </span>
              </div>
            </div>
          );
        })}
      </div>

      <section className="rounded-xl border border-sky-200 bg-sky-50 px-5 py-4 text-sm text-sky-900">
        <p className="font-semibold">Callback endpoint</p>
        <p className="mt-1 font-mono text-xs break-all">{callbackUrl}</p>
        <p className="mt-2 text-sky-800">
          Point Daraja here and send the shared secret in <code className="font-mono">x-mpesa-secret</code>.
          The school is resolved from the host, never from the payload. C2B confirmations and successful
          STK callbacks are accepted; duplicate receipt numbers are ignored.
        </p>
      </section>

      {canReconcile ? (
        <MpesaStkForm students={students} invoices={openInvoices} />
      ) : null}

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">
            Needs review{" "}
            <span className="font-normal text-slate-500">({unmatched.length})</span>
          </h2>
          <Link className="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-800 hover:underline" href="/fees/reconciliation">
            <RefreshCw className="size-3.5" aria-hidden /> Refresh
          </Link>
        </div>

        {unmatched.length === 0 ? (
          <p className="card card-pad text-sm text-slate-500">
            Nothing waiting. New receipts appear here when no single open invoice can absorb them.
          </p>
        ) : (
          <div className="space-y-3">
            {unmatched.map((transaction) => {
              const reference = transaction.accountReference?.trim();
              const invoiceSuggestion = reference
                ? invoiceOptions.find(
                    (invoice) => normalise(invoice.invoiceNo) === normalise(reference),
                  )
                : undefined;
              const studentSuggestion = reference
                ? students.find(
                    (student) => normalise(student.admissionNo) === normalise(reference),
                  )
                : undefined;

              return (
                <MpesaReviewCard
                  key={transaction.id}
                  transaction={{
                    id: transaction.id,
                    transId: transaction.transId,
                    amountCents: transaction.amountCents,
                    currency: transaction.currency,
                    accountReference: transaction.accountReference,
                    msisdn: transaction.msisdn,
                    transTime: transaction.transTime,
                    matchNote: transaction.matchNote,
                    createdAt: transaction.createdAt,
                  }}
                  students={students}
                  invoices={invoiceOptions}
                  timezone={tenant.timezone}
                  suggestedStudentId={invoiceSuggestion?.studentId ?? studentSuggestion?.id}
                  suggestedInvoiceId={invoiceSuggestion?.id}
                />
              );
            })}
          </div>
        )}
        {!canReconcile ? (
          <p className="text-xs text-slate-500">
            You can view the queue, but matching and ignoring require the payments permission.
          </p>
        ) : null}
      </section>

      <section className="card overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="text-sm font-semibold">Recently matched</h2>
        </div>
        {matched.length === 0 ? (
          <p className="px-5 py-8 text-sm text-slate-500">No matched receipts yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200">
              <thead className="bg-slate-50">
                <tr>
                  <th className="th">Receipt</th>
                  <th className="th">Learner</th>
                  <th className="th">Invoice</th>
                  <th className="th">Matched</th>
                  <th className="th">By</th>
                  <th className="th text-right">Amount</th>
                  <th className="th">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {matched.map((transaction) => (
                  <tr key={transaction.id}>
                    <td className="td font-mono text-xs">{transaction.transId}</td>
                    <td className="td text-sm">
                      {transaction.payment?.invoice?.student
                        ? `${transaction.payment.invoice.student.firstName} ${transaction.payment.invoice.student.lastName}`
                        : "—"}
                    </td>
                    <td className="td">
                      {transaction.payment?.invoice ? (
                        <Link
                          className="font-mono text-xs text-emerald-800 hover:underline"
                          href={`/fees/invoices/${transaction.payment.invoice.id}`}
                        >
                          {transaction.payment.invoice.invoiceNo}
                        </Link>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="td text-sm text-slate-500">
                      {formatDateTime(transaction.matchedAt, tenant.timezone)}
                    </td>
                    <td className="td text-sm">
                      {transaction.matchedBy
                        ? `${transaction.matchedBy.firstName} ${transaction.matchedBy.lastName}`
                        : "Automatic"}
                    </td>
                    <td className="td text-right font-mono font-medium text-emerald-700">
                      {formatMoney(transaction.amountCents, transaction.currency)}
                    </td>
                    {canReconcile ? (
                      <td className="td">
                        <MpesaReverseForm transactionId={transaction.id} />
                      </td>
                    ) : (
                      <td className="td text-xs text-slate-400">View only</td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {ignored.length > 0 ? (
        <section className="card overflow-hidden">
          <div className="border-b border-slate-200 px-5 py-4">
            <h2 className="text-sm font-semibold">Ignored</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200">
              <thead className="bg-slate-50">
                <tr>
                  <th className="th">Receipt</th>
                  <th className="th">Reason</th>
                  <th className="th">Ignored</th>
                  <th className="th">By</th>
                  <th className="th text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {ignored.map((transaction) => (
                  <tr key={transaction.id}>
                    <td className="td font-mono text-xs">{transaction.transId}</td>
                    <td className="td text-sm">{transaction.ignoreReason ?? "—"}</td>
                    <td className="td text-sm text-slate-500">
                      {formatDateTime(transaction.matchedAt, tenant.timezone)}
                    </td>
                    <td className="td text-sm">
                      {transaction.matchedBy
                        ? `${transaction.matchedBy.firstName} ${transaction.matchedBy.lastName}`
                        : "—"}
                    </td>
                    <td className="td text-right font-mono text-slate-600">
                      {formatMoney(transaction.amountCents, transaction.currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </div>
  );
}
