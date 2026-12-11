import { prisma } from "@/lib/db";
import { getInvoice, getStudentFeeStatement, recordPayment } from "@/lib/repositories/fees";
import type { PaymentInput } from "@/lib/validators";

try {
  process.loadEnvFile();
} catch {
  // DATABASE_URL may already be exported.
}

let failures = 0;

function check(name: string, condition: boolean, detail = "") {
  if (condition) console.log(`PASS  ${name}`);
  else {
    failures += 1;
    console.error(`FAIL  ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

async function expectReject(name: string, run: () => Promise<unknown>, needle: string) {
  try {
    await run();
    check(name, false, "call unexpectedly succeeded");
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    check(name, message.includes(needle), message);
  }
}

async function main() {
  const tenant = await prisma.tenant.findUniqueOrThrow({ where: { slug: "kianda" } });
  const receiver = await prisma.user.findUniqueOrThrow({ where: { email: "bursar@kianda.ac.ke" } });

  // Every invoice total must equal the sum of its lines.
  const invoices = await prisma.invoice.findMany({
    where: { tenantId: tenant.id },
    include: { lines: true },
  });
  const totalsMatch = invoices.every(
    (invoice) =>
      invoice.lines.reduce((sum, line) => sum + line.amountCents * line.quantity, 0) ===
      invoice.totalCents,
  );
  check("invoice totals equal their line totals", totalsMatch);

  const integers = invoices.every(
    (invoice) => Number.isInteger(invoice.totalCents) && Number.isInteger(invoice.paidCents),
  );
  check("invoice balances are stored as integer cents", integers);

  const invoice = invoices.find(
    (candidate) => candidate.status === "ISSUED" && candidate.paidCents === 0,
  );
  if (!invoice) {
    check("seed provides an unpaid invoice to exercise", false);
    return;
  }

  const otherStudent = await prisma.student.findFirstOrThrow({
    where: { tenantId: tenant.id, id: { not: invoice.studentId } },
    select: { id: true },
  });

  const base: Omit<PaymentInput, "studentId" | "invoiceId" | "amountCents"> = {
    currency: invoice.currency,
    method: "CASH",
    reference: "VERIFY-FEES",
    notes: "Temporary verification payment",
  };

  await expectReject(
    "payment without an invoice is refused while a balance is open",
    () =>
      recordPayment(tenant.id, receiver.id, {
        ...base,
        studentId: invoice.studentId,
        amountCents: 100,
      }),
    "Select an invoice for this payment.",
  );

  await expectReject(
    "payment cannot exceed the invoice balance",
    () =>
      recordPayment(tenant.id, receiver.id, {
        ...base,
        studentId: invoice.studentId,
        invoiceId: invoice.id,
        amountCents: invoice.totalCents - invoice.paidCents + 100,
      }),
    "Payment exceeds the balance due",
  );

  await expectReject(
    "payment cannot be applied to another learner's invoice",
    () =>
      recordPayment(tenant.id, receiver.id, {
        ...base,
        studentId: otherStudent.id,
        invoiceId: invoice.id,
        amountCents: 100,
      }),
    "Invoice does not belong to this student.",
  );

  const selfOnly = await getInvoice("tenant-that-does-not-exist", invoice.id);
  check("invoice lookup is tenant scoped", selfOnly === null);

  let createdPaymentId: string | null = null;
  try {
    const before = invoice.paidCents;
    const payment = await recordPayment(tenant.id, receiver.id, {
      ...base,
      studentId: invoice.studentId,
      invoiceId: invoice.id,
      amountCents: 100,
    });
    createdPaymentId = payment.id;

    check("receipt number follows RCT-YYYY-NNNNN", /^RCT-\d{4}-\d{5}$/.test(payment.receiptNo), payment.receiptNo);
    check("payment is linked to the invoice", payment.invoiceId === invoice.id);

    const after = await prisma.invoice.findUniqueOrThrow({
      where: { id: invoice.id },
      select: { paidCents: true, status: true },
    });
    check("invoice balance increases by the amount paid", after.paidCents === before + 100);
    check("partially paid invoice moves to PARTIAL", after.status === "PARTIAL", after.status);

    const statement = await getStudentFeeStatement(tenant.id, invoice.studentId);
    check(
      "statement balance equals invoiced minus paid",
      !!statement && statement.balanceCents === statement.invoicedCents - statement.paidCents,
    );
  } finally {
    if (createdPaymentId) {
      await prisma.payment.delete({ where: { id: createdPaymentId } }).catch(() => {});
    }
    await prisma.invoice
      .update({
        where: { id: invoice.id },
        data: { paidCents: invoice.paidCents, status: invoice.status },
      })
      .catch(() => {});
  }

  if (failures > 0) {
    console.error(`\n${failures} fee check(s) failed.`);
    process.exitCode = 1;
  } else {
    console.log("\nAll fee checks passed.");
  }
}

main()
  .finally(() => prisma.$disconnect())
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
