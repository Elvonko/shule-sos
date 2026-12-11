import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requirePermission } from "@/lib/auth";
import { listActiveFeeItems, listStudentOptions } from "@/lib/repositories/fees";
import { listReferenceData } from "@/lib/repositories/overview";
import { InvoiceForm } from "@/components/invoice-form";
import { createInvoiceAction } from "../../actions";

export const metadata: Metadata = { title: "New invoice" };

export default async function NewInvoicePage({
  searchParams,
}: {
  searchParams: Promise<{ studentId?: string }>;
}) {
  const { tenant } = await requirePermission("fees:write");
  const { studentId } = await searchParams;

  const [students, feeItems, references] = await Promise.all([
    listStudentOptions(tenant.id),
    listActiveFeeItems(tenant.id),
    listReferenceData(tenant.id),
  ]);

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Link className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900" href="/fees/invoices">
        <ArrowLeft className="size-4" aria-hidden /> Back to invoices
      </Link>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Issue an invoice</h1>
        <p className="mt-1 text-sm text-slate-600">
          Amounts come from the fee structure, so the client cannot change what is billed.
        </p>
      </div>
      <div className="card card-pad">
        <InvoiceForm
          action={createInvoiceAction}
          students={students}
          feeItems={feeItems}
          academicYears={references.academicYears.map((y) => ({ id: y.id, name: y.name }))}
          currency={tenant.currency}
          initialStudentId={studentId}
        />
      </div>
    </div>
  );
}
