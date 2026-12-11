import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Ban, UserRound } from "lucide-react";
import { requireSession } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { getInvoice } from "@/lib/repositories/fees";
import { formatDate, formatDateTime, statusStyle, titleCase } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { PaymentForm } from "@/components/payment-form";
import { AccessDenied } from "@/components/access-denied";
import { recordPaymentAction, voidInvoiceAction } from "../../actions";

export const metadata: Metadata = { title: "Invoice" };

export default async function InvoiceDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { tenant, session } = await requireSession();
  if (!can(session.role, "fees:read")) {
    return <AccessDenied permission="fees:read" />;
  }

  const { id } = await params;
  const invoice = await getInvoice(tenant.id, id);
  if (!invoice) notFound();

  const canWrite = can(session.role, "fees:write");
  const canTakePayments = can(session.role, "payments:write");
  const balance = Math.max(0, invoice.totalCents - invoice.paidCents);
  const isVoid = invoice.status === "VOID";
  const isPaid = invoice.status === "PAID";

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <Link className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900" href="/fees/invoices">
        <ArrowLeft className="size-4" aria-hidden /> Back to invoices
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-mono text-2xl font-semibold tracking-tight">{invoice.invoiceNo}</h1>
            <span className={["badge", statusStyle(invoice.status)].join(" ")}>{titleCase(invoice.status)}</span>
          </div>
          <p className="mt-1 text-sm text-slate-600">
            Issued {formatDate(invoice.createdAt, tenant.timezone)}
            {invoice.dueDate ? ` · due ${formatDate(invoice.dueDate, tenant.timezone)}` : ""}
            {invoice.academicYear ? ` · ${invoice.academicYear.name}` : ""}
          </p>
        </div>
        <Link className="btn btn-secondary" href={`/fees/students/${invoice.student.id}`}>
          <UserRound className="size-4" aria-hidden /> Learner statement
        </Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="card card-pad">
          <p className="text-sm text-slate-500">Total</p>
          <p className="mt-1 font-mono text-xl font-semibold">{formatMoney(invoice.totalCents, invoice.currency)}</p>
        </div>
        <div className="card card-pad">
          <p className="text-sm text-slate-500">Paid</p>
          <p className="mt-1 font-mono text-xl font-semibold text-emerald-700">{formatMoney(invoice.paidCents, invoice.currency)}</p>
        </div>
        <div className="card card-pad">
          <p className="text-sm text-slate-500">Balance</p>
          <p className="mt-1 font-mono text-xl font-semibold text-slate-900">{formatMoney(balance, invoice.currency)}</p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <section className="card overflow-hidden lg:col-span-2">
          <div className="border-b border-slate-200 px-5 py-4">
            <h2 className="text-sm font-semibold">Charges</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200">
              <thead className="bg-slate-50">
                <tr>
                  <th className="th">Description</th>
                  <th className="th text-right">Qty</th>
                  <th className="th text-right">Amount</th>
                  <th className="th text-right">Line total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {invoice.lines.map((line) => (
                  <tr key={line.id}>
                    <td className="td font-medium text-slate-900">{line.description}</td>
                    <td className="td text-right">{line.quantity}</td>
                    <td className="td text-right font-mono">{formatMoney(line.amountCents, invoice.currency)}</td>
                    <td className="td text-right font-mono">{formatMoney(line.amountCents * line.quantity, invoice.currency)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-slate-50">
                <tr>
                  <td className="td font-semibold" colSpan={3}>Total</td>
                  <td className="td text-right font-mono font-semibold">{formatMoney(invoice.totalCents, invoice.currency)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
          {invoice.notes ? (
            <p className="border-t border-slate-200 px-5 py-3 text-sm whitespace-pre-wrap text-slate-600">{invoice.notes}</p>
          ) : null}
        </section>

        <div className="space-y-6">
          <section className="card card-pad">
            <h2 className="text-sm font-semibold">Learner</h2>
            <Link className="mt-3 block text-sm font-medium text-emerald-800 hover:underline" href={`/students/${invoice.student.id}`}>
              {invoice.student.firstName} {invoice.student.lastName}
            </Link>
            <p className="text-xs text-slate-500">
              {invoice.student.admissionNo} · {invoice.student.schoolClass?.name ?? "No class"}
            </p>
          </section>

          {canTakePayments && !isVoid && !isPaid ? (
            <section className="card card-pad">
              <h2 className="text-sm font-semibold">Record a payment</h2>
              <p className="mt-1 text-xs text-slate-500">Applies directly to this invoice.</p>
              <div className="mt-4">
                <PaymentForm
                  action={recordPaymentAction}
                  students={[{ id: invoice.student.id, firstName: invoice.student.firstName, lastName: invoice.student.lastName, admissionNo: invoice.student.admissionNo }]}
                  invoices={[{ id: invoice.id, invoiceNo: invoice.invoiceNo, totalCents: invoice.totalCents, paidCents: invoice.paidCents }]}
                  currency={invoice.currency}
                  initialStudentId={invoice.student.id}
                  initialInvoiceId={invoice.id}
                  lockStudent
                  lockInvoice
                />
              </div>
            </section>
          ) : null}

          {canWrite && !isVoid ? (
            <section className="card card-pad">
              <h2 className="text-sm font-semibold">Danger zone</h2>
              {invoice.paidCents > 0 ? (
                <p className="mt-2 text-xs text-slate-500">
                  This invoice has payments, so it cannot be voided. Reverse the payment first.
                </p>
              ) : (
                <details className="mt-3">
                  <summary className="cursor-pointer text-sm font-medium text-red-700">Void this invoice</summary>
                  <p className="mt-2 text-xs text-slate-500">
                    Voiding removes the balance but keeps the record for audit. This cannot be undone.
                  </p>
                  <form action={voidInvoiceAction} className="mt-3">
                    <input type="hidden" name="id" value={invoice.id} />
                    <button className="btn btn-secondary text-red-700" type="submit">
                      <Ban className="size-4" aria-hidden /> Confirm void
                    </button>
                  </form>
                </details>
              )}
            </section>
          ) : null}
        </div>
      </div>

      <section className="card overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="text-sm font-semibold">Payments ({invoice.payments.length})</h2>
        </div>
        {invoice.payments.length === 0 ? (
          <p className="px-5 py-8 text-sm text-slate-500">No payments recorded on this invoice.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200">
              <thead className="bg-slate-50">
                <tr>
                  <th className="th">Receipt</th>
                  <th className="th">When</th>
                  <th className="th">Method</th>
                  <th className="th">Reference</th>
                  <th className="th">Received by</th>
                  <th className="th text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {invoice.payments.map((payment) => (
                  <tr key={payment.id}>
                    <td className="td font-mono text-xs">{payment.receiptNo}</td>
                    <td className="td text-sm">{formatDateTime(payment.paidAt, tenant.timezone)}</td>
                    <td className="td">{titleCase(payment.method.toLowerCase())}</td>
                    <td className="td font-mono text-xs">{payment.reference ?? "—"}</td>
                    <td className="td text-sm">
                      {payment.receivedBy ? `${payment.receivedBy.firstName} ${payment.receivedBy.lastName}` : "—"}
                    </td>
                    <td className="td text-right font-mono font-medium text-emerald-700">
                      {formatMoney(payment.amountCents, payment.currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
