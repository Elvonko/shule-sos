import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, FilePlus2 } from "lucide-react";
import { requireSession } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { getStudent } from "@/lib/repositories/students";
import { getStudentFeeStatement } from "@/lib/repositories/fees";
import { formatDate, formatDateTime, statusStyle, titleCase } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { PaymentForm } from "@/components/payment-form";
import { AccessDenied } from "@/components/access-denied";
import { recordPaymentAction } from "../../actions";

export const metadata: Metadata = { title: "Fee statement" };

export default async function StudentStatementPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { tenant, session } = await requireSession();
  if (!can(session.role, "fees:read")) {
    return <AccessDenied permission="fees:read" />;
  }

  const { id } = await params;
  const [student, statement] = await Promise.all([
    getStudent(tenant.id, id),
    getStudentFeeStatement(tenant.id, id),
  ]);
  if (!student || !statement) notFound();

  const canWrite = can(session.role, "fees:write");
  const canTakePayments = can(session.role, "payments:write");
  const openInvoices = statement.invoices.filter((invoice) => invoice.status !== "PAID");

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <Link className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900" href={`/students/${student.id}`}>
        <ArrowLeft className="size-4" aria-hidden /> Back to learner
      </Link>

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Fee statement</h1>
          <p className="mt-1 text-sm text-slate-600">
            {student.firstName} {student.lastName} · <span className="font-mono">{student.admissionNo}</span> ·{" "}
            {student.schoolClass?.name ?? "No class"}
          </p>
        </div>
        {canWrite ? (
          <Link className="btn btn-primary" href={`/fees/invoices/new?studentId=${student.id}`}>
            <FilePlus2 className="size-4" aria-hidden /> Issue invoice
          </Link>
        ) : null}
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="card card-pad">
          <p className="text-sm text-slate-500">Invoiced</p>
          <p className="mt-1 font-mono text-xl font-semibold">{formatMoney(statement.invoicedCents, tenant.currency)}</p>
        </div>
        <div className="card card-pad">
          <p className="text-sm text-slate-500">Paid</p>
          <p className="mt-1 font-mono text-xl font-semibold text-emerald-700">{formatMoney(statement.paidCents, tenant.currency)}</p>
        </div>
        <div className="card card-pad">
          <p className="text-sm text-slate-500">Balance</p>
          <p className="mt-1 font-mono text-xl font-semibold">{formatMoney(statement.balanceCents, tenant.currency)}</p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <section className="card overflow-hidden lg:col-span-2">
          <div className="border-b border-slate-200 px-5 py-4">
            <h2 className="text-sm font-semibold">Invoices</h2>
          </div>
          {statement.invoices.length === 0 ? (
            <p className="px-5 py-8 text-sm text-slate-500">No invoices issued to this learner yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="th">Invoice</th>
                    <th className="th">Issued</th>
                    <th className="th text-right">Total</th>
                    <th className="th text-right">Paid</th>
                    <th className="th text-right">Balance</th>
                    <th className="th">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {statement.invoices.map((invoice) => (
                    <tr key={invoice.id} className="hover:bg-slate-50">
                      <td className="td">
                        <Link className="font-mono text-xs font-medium text-emerald-800 hover:underline" href={`/fees/invoices/${invoice.id}`}>
                          {invoice.invoiceNo}
                        </Link>
                      </td>
                      <td className="td text-sm text-slate-500">{formatDate(invoice.createdAt, tenant.timezone)}</td>
                      <td className="td text-right font-mono">{formatMoney(invoice.totalCents, invoice.currency)}</td>
                      <td className="td text-right font-mono text-emerald-700">{formatMoney(invoice.paidCents, invoice.currency)}</td>
                      <td className="td text-right font-mono font-semibold">
                        {formatMoney(Math.max(0, invoice.totalCents - invoice.paidCents), invoice.currency)}
                      </td>
                      <td className="td">
                        <span className={["badge", statusStyle(invoice.status)].join(" ")}>{titleCase(invoice.status)}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {canTakePayments ? (
          <section className="card card-pad">
            <h2 className="text-sm font-semibold">Record a payment</h2>
            <p className="mt-1 text-xs text-slate-500">Receipts apply to this learner.</p>
            <div className="mt-4">
              <PaymentForm
                action={recordPaymentAction}
                students={[{ id: student.id, firstName: student.firstName, lastName: student.lastName, admissionNo: student.admissionNo }]}
                invoices={openInvoices.map((invoice) => ({
                  id: invoice.id,
                  invoiceNo: invoice.invoiceNo,
                  totalCents: invoice.totalCents,
                  paidCents: invoice.paidCents,
                  studentId: student.id,
                  studentName: `${student.firstName} ${student.lastName}`,
                }))}
                currency={tenant.currency}
                initialStudentId={student.id}
                lockStudent
              />
            </div>
          </section>
        ) : null}
      </div>

      <section className="card overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="text-sm font-semibold">Payments ({statement.payments.length})</h2>
        </div>
        {statement.payments.length === 0 ? (
          <p className="px-5 py-8 text-sm text-slate-500">No payments recorded for this learner.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200">
              <thead className="bg-slate-50">
                <tr>
                  <th className="th">Receipt</th>
                  <th className="th">Invoice</th>
                  <th className="th">When</th>
                  <th className="th">Method</th>
                  <th className="th">Reference</th>
                  <th className="th text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {statement.payments.map((payment) => (
                  <tr key={payment.id}>
                    <td className="td font-mono text-xs">{payment.receiptNo}</td>
                    <td className="td font-mono text-xs">{payment.invoice?.invoiceNo ?? "Credit"}</td>
                    <td className="td text-sm">{formatDateTime(payment.paidAt, tenant.timezone)}</td>
                    <td className="td">{titleCase(payment.method.toLowerCase())}</td>
                    <td className="td font-mono text-xs">{payment.reference ?? "—"}</td>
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
