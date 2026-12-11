import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requirePermission } from "@/lib/auth";
import { listOpenInvoices, listStudentOptions } from "@/lib/repositories/fees";
import { PaymentForm } from "@/components/payment-form";
import { recordPaymentAction } from "../../actions";

export const metadata: Metadata = { title: "Record payment" };

export default async function NewPaymentPage() {
  const { tenant } = await requirePermission("payments:write");
  const [students, openInvoices] = await Promise.all([
    listStudentOptions(tenant.id),
    listOpenInvoices(tenant.id),
  ]);

  const invoices = openInvoices.map((invoice) => ({
    id: invoice.id,
    invoiceNo: invoice.invoiceNo,
    totalCents: invoice.totalCents,
    paidCents: invoice.paidCents,
    studentId: invoice.student.id,
    studentName: `${invoice.student.firstName} ${invoice.student.lastName}`,
  }));

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <Link className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900" href="/fees/payments">
        <ArrowLeft className="size-4" aria-hidden /> Back to payments
      </Link>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Record a payment</h1>
        <p className="mt-1 text-sm text-slate-600">
          Receipts are numbered automatically and every entry is audited.
        </p>
      </div>
      <div className="card card-pad">
        <PaymentForm
          action={recordPaymentAction}
          students={students}
          invoices={invoices}
          currency={tenant.currency}
        />
      </div>
    </div>
  );
}
