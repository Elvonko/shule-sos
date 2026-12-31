import { Prisma } from "@prisma/client";
import type { Payment } from "@prisma/client";
import { prisma } from "@/lib/db";
import type { NormalizedMpesaPayment } from "@/lib/mpesa";
import type { FeeItemInput, InvoiceInput, PaymentInput } from "@/lib/validators";

type QueryClient = typeof prisma | Prisma.TransactionClient;

async function nextSequence(
  tenantId: string,
  prefix: string,
  field: "invoiceNo" | "receiptNo",
  db: QueryClient = prisma,
): Promise<string> {
  // Count within tenant to generate a readable number. The unique constraint is
  // the real guard; callers retry once on conflict.
  const where = { tenantId } as const;
  const count =
    field === "invoiceNo"
      ? await db.invoice.count({ where })
      : await db.payment.count({ where });
  const n = count + 1;
  const stamp = new Date().getFullYear();
  return `${prefix}-${stamp}-${String(n).padStart(5, "0")}`;
}

export async function listFeeItems(tenantId: string) {
  return prisma.feeItem.findMany({
    where: { tenantId },
    orderBy: [{ active: "desc" }, { name: "asc" }],
    include: {
      academicYear: { select: { name: true } },
      schoolClass: { select: { name: true } },
      _count: { select: { invoiceLines: true } },
    },
  });
}

export async function createFeeItem(tenantId: string, input: FeeItemInput) {
  if (input.academicYearId) {
    const year = await prisma.academicYear.findFirst({
      where: { id: input.academicYearId, tenantId },
      select: { id: true },
    });
    if (!year) throw new Error("Academic year not found.");
  }
  if (input.schoolClassId) {
    const cls = await prisma.schoolClass.findFirst({
      where: { id: input.schoolClassId, tenantId },
      select: { id: true },
    });
    if (!cls) throw new Error("Class not found.");
  }

  const duplicate = await prisma.feeItem.findFirst({
    where: {
      tenantId,
      name: input.name,
      academicYearId: input.academicYearId ?? null,
      schoolClassId: input.schoolClassId ?? null,
    },
    select: { id: true },
  });
  if (duplicate) throw new Error("A fee item with that name and scope already exists.");

  return prisma.feeItem.create({
    data: {
      tenantId,
      name: input.name,
      amountCents: input.amountCents,
      currency: input.currency,
      academicYearId: input.academicYearId ?? null,
      schoolClassId: input.schoolClassId ?? null,
      active: true,
    },
  });
}

export async function setFeeItemActive(
  tenantId: string,
  id: string,
  active: boolean,
) {
  const result = await prisma.feeItem.updateMany({
    where: { id, tenantId },
    data: { active },
  });
  if (result.count === 0) throw new Error("Fee item not found.");
}

export async function listInvoices(
  tenantId: string,
  options: { q?: string; status?: string } = {},
) {
  const q = (options.q ?? "").trim();
  const status = (options.status ?? "").trim();

  return prisma.invoice.findMany({
    where: {
      tenantId,
      ...(status ? { status } : {}),
      ...(q
        ? {
            OR: [
              { invoiceNo: { contains: q } },
              { student: { firstName: { contains: q } } },
              { student: { lastName: { contains: q } } },
              { student: { admissionNo: { contains: q } } },
            ],
          }
        : {}),
    },
    orderBy: { createdAt: "desc" },
    take: 100,
    include: {
      student: { select: { id: true, firstName: true, lastName: true, admissionNo: true } },
      academicYear: { select: { name: true } },
      _count: { select: { lines: true, payments: true } },
    },
  });
}

export async function getInvoice(tenantId: string, id: string) {
  return prisma.invoice.findFirst({
    where: { id, tenantId },
    include: {
      student: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          admissionNo: true,
          schoolClass: { select: { name: true } },
        },
      },
      academicYear: { select: { name: true } },
      lines: { include: { feeItem: { select: { name: true } } }, orderBy: { id: "asc" } },
      payments: {
        orderBy: { paidAt: "desc" },
        include: { receivedBy: { select: { firstName: true, lastName: true } } },
      },
    },
  });
}

export async function createInvoice(tenantId: string, input: InvoiceInput) {
  const student = await prisma.student.findFirst({
    where: { id: input.studentId, tenantId },
    select: { id: true },
  });
  if (!student) throw new Error("Student not found.");

  if (input.academicYearId) {
    const year = await prisma.academicYear.findFirst({
      where: { id: input.academicYearId, tenantId },
      select: { id: true },
    });
    if (!year) throw new Error("Academic year not found.");
  }

  // Validate any referenced fee items belong to this tenant.
  const feeItemIds = input.lines.map((l) => l.feeItemId).filter((id): id is string => !!id);
  if (feeItemIds.length > 0) {
    const found = await prisma.feeItem.findMany({
      where: { tenantId, id: { in: feeItemIds } },
      select: { id: true },
    });
    if (found.length !== new Set(feeItemIds).size) {
      throw new Error("One or more fee items were not found.");
    }
  }

  const totalCents = input.lines.reduce((sum, l) => sum + l.amountCents * l.quantity, 0);
  if (totalCents <= 0) throw new Error("Invoice total must be greater than zero.");

  // Generate a readable invoice number; retry once on the unlikely collision.
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const invoiceNo = await nextSequence(tenantId, "INV", "invoiceNo");
    try {
      return await prisma.invoice.create({
        data: {
          tenantId,
          studentId: input.studentId,
          academicYearId: input.academicYearId ?? null,
          invoiceNo,
          status: "ISSUED",
          totalCents,
          paidCents: 0,
          currency: input.currency,
          dueDate: input.dueDate ?? null,
          notes: input.notes ?? null,
          lines: {
            create: input.lines.map((line) => ({
              feeItemId: line.feeItemId ?? null,
              description: line.description,
              quantity: line.quantity,
              amountCents: line.amountCents,
            })),
          },
        },
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : "";
      if (attempt === 0 && msg.includes("Unique constraint")) continue;
      throw error;
    }
  }

  throw new Error("Could not generate an invoice number. Try again.");
}

export async function voidInvoice(tenantId: string, invoiceId: string) {
  return prisma.$transaction(async (tx) => {
    const invoice = await tx.invoice.findFirst({
      where: { id: invoiceId, tenantId },
      select: { id: true, status: true, paidCents: true, invoiceNo: true },
    });
    if (!invoice) throw new Error("Invoice not found.");
    if (invoice.status === "VOID") throw new Error("Invoice is already void.");
    if (invoice.paidCents > 0) throw new Error("Cannot void an invoice that has payments. Record a reversal instead.");

    await tx.invoice.update({
      where: { id: invoice.id },
      data: { status: "VOID" },
    });
    return invoice;
  });
}

async function applyPayment(
  tx: Prisma.TransactionClient,
  tenantId: string,
  receivedByUserId: string | null,
  input: PaymentInput,
): Promise<Payment> {
  const student = await tx.student.findFirst({
    where: { id: input.studentId, tenantId },
    select: { id: true },
  });
  if (!student) throw new Error("Student not found.");

  if (!input.invoiceId) {
    // An unallocated payment never reduces a balance, so only allow it when the
    // learner has nothing outstanding. Otherwise the bursar must pick an invoice.
    const open = await tx.invoice.count({
      where: {
        tenantId,
        studentId: input.studentId,
        status: { in: ["ISSUED", "PARTIAL"] },
      },
    });
    if (open > 0) throw new Error("Select an invoice for this payment.");
  }

  let invoice: { id: string; studentId: string; totalCents: number; paidCents: number; status: string; currency: string } | null = null;

  if (input.invoiceId) {
    invoice = await tx.invoice.findFirst({
      where: { id: input.invoiceId, tenantId },
      select: { id: true, studentId: true, totalCents: true, paidCents: true, status: true, currency: true },
    });
    if (!invoice) throw new Error("Invoice not found.");
    if (invoice.studentId !== input.studentId) throw new Error("Invoice does not belong to this student.");
    if (invoice.status === "VOID") throw new Error("Cannot pay a void invoice.");
    if (invoice.status === "PAID") throw new Error("Invoice is already fully paid.");
    if (input.currency !== invoice.currency) throw new Error("Payment currency must match the invoice.");
    const balance = invoice.totalCents - invoice.paidCents;
    if (input.amountCents > balance) {
      throw new Error(`Payment exceeds the balance due (${formatCentsPlain(balance, invoice.currency)}).`);
    }
  }

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const receiptNo = await nextSequence(tenantId, "RCT", "receiptNo", tx);
    try {
      const payment = await tx.payment.create({
        data: {
          tenantId,
          studentId: input.studentId,
          invoiceId: input.invoiceId ?? null,
          receiptNo,
          amountCents: input.amountCents,
          currency: input.currency,
          method: input.method,
          reference: input.reference ?? null,
          paidAt: input.paidAt ?? new Date(),
          notes: input.notes ?? null,
          receivedByUserId,
        },
      });

      if (invoice) {
        const newPaid = invoice.paidCents + input.amountCents;
        const newStatus = newPaid >= invoice.totalCents ? "PAID" : "PARTIAL";
        await tx.invoice.update({
          where: { id: invoice.id },
          data: { paidCents: newPaid, status: newStatus },
        });
      }

      return payment;
    } catch (error) {
      const msg = error instanceof Error ? error.message : "";
      if (attempt === 0 && msg.includes("Unique constraint")) continue;
      throw error;
    }
  }

  throw new Error("Could not generate a receipt number. Try again.");
}

export async function recordPayment(
  tenantId: string,
  receivedByUserId: string | null,
  input: PaymentInput,
) {
  return prisma.$transaction((tx) => applyPayment(tx, tenantId, receivedByUserId, input));
}

type MpesaInvoiceCandidate = {
  id: string;
  studentId: string;
  totalCents: number;
  paidCents: number;
  currency: string;
};

type MpesaMatchPlan = {
  studentId: string;
  allocations: Array<{ invoiceId: string; amountCents: number }>;
};

async function resolveMpesaMatch(
  tx: Prisma.TransactionClient,
  tenantId: string,
  input: NormalizedMpesaPayment,
): Promise<MpesaMatchPlan | null> {
  const reference = input.accountReference?.trim();
  if (!reference) return null;

  // Some schools tell parents to use the invoice number; others use the
  // admission number. Try the invoice first, then the learner.
  const variants = Array.from(
    new Set([
      reference,
      reference.toUpperCase(),
      reference.replace(/\s+/g, "").toUpperCase(),
    ]),
  );
  const invoice = await tx.invoice.findFirst({
    where: { tenantId, invoiceNo: { in: variants } },
    select: { id: true, studentId: true, totalCents: true, paidCents: true, currency: true, status: true },
  });
  if (invoice) {
    if (invoice.status !== "ISSUED" && invoice.status !== "PARTIAL") return null;
    if (invoice.totalCents - invoice.paidCents < input.amountCents) return null;
    return {
      studentId: invoice.studentId,
      allocations: [{ invoiceId: invoice.id, amountCents: input.amountCents }],
    };
  }

  const student = await tx.student.findFirst({
    where: { tenantId, admissionNo: { in: variants } },
    select: { id: true },
  });
  if (!student) return null;

  const invoices = await tx.invoice.findMany({
    where: { tenantId, studentId: student.id, status: { in: ["ISSUED", "PARTIAL"] } },
    orderBy: [{ dueDate: "asc" }, { createdAt: "asc" }],
    select: { id: true, studentId: true, totalCents: true, paidCents: true, currency: true },
  });

  // Prefer an exact single-invoice match. If the receipt is larger, allocate
  // automatically across open invoices oldest-first.
  const candidates = invoices.filter(
    (candidate) => candidate.totalCents - candidate.paidCents >= input.amountCents,
  );
  if (candidates.length === 1) {
    return {
      studentId: student.id,
      allocations: [{ invoiceId: candidates[0].id, amountCents: input.amountCents }],
    };
  }

  let remainingCents = input.amountCents;
  const allocations: Array<{ invoiceId: string; amountCents: number }> = [];
  for (const candidate of invoices) {
    if (remainingCents <= 0) break;
    const balanceCents = candidate.totalCents - candidate.paidCents;
    if (balanceCents <= 0) continue;
    const amountCents = Math.min(balanceCents, remainingCents);
    allocations.push({ invoiceId: candidate.id, amountCents });
    remainingCents -= amountCents;
  }
  if (remainingCents !== 0) return null;
  return { studentId: student.id, allocations };
}

export async function ingestMpesaTransaction(
  tenantId: string,
  currency: string,
  input: NormalizedMpesaPayment,
) {
  let reconciledInput = input;
  if (input.checkoutRequestId) {
    const stkRequest = await prisma.mpesaStkRequest.findUnique({
      where: { checkoutRequestId: input.checkoutRequestId },
      select: { tenantId: true, accountReference: true, amountCents: true },
    });
    if (stkRequest?.tenantId === tenantId) {
      reconciledInput =
        input.amountCents === stkRequest.amountCents
          ? { ...input, accountReference: input.accountReference ?? stkRequest.accountReference }
          : { ...input, accountReference: null };
      await prisma.mpesaStkRequest.update({
        where: { checkoutRequestId: input.checkoutRequestId },
        data: {
          status: input.amountCents === stkRequest.amountCents ? "COMPLETED" : "AMOUNT_MISMATCH",
          rawResponse: input.rawPayload,
        },
      });
    }
  }

  let transaction;
  try {
    transaction = await prisma.mpesaTransaction.create({
      data: {
        tenantId,
      transId: reconciledInput.transId,
      amountCents: reconciledInput.amountCents,
        currency,
      accountReference: reconciledInput.accountReference,
      msisdn: reconciledInput.msisdn,
      transTime: reconciledInput.transTime,
      rawPayload: reconciledInput.rawPayload,
      shortCode: reconciledInput.shortCode,
      checkoutRequestId: reconciledInput.checkoutRequestId,
      merchantRequestId: reconciledInput.merchantRequestId,
      providerStatus: reconciledInput.providerStatus,
      },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const existing = await prisma.mpesaTransaction.findUniqueOrThrow({
        where: { tenantId_transId: { tenantId, transId: reconciledInput.transId } },
      });
      return { transaction: existing, duplicate: true };
    }
    throw error;
  }

  try {
    const matched = await prisma.$transaction(async (tx) => {
      const current = await tx.mpesaTransaction.findFirst({
        where: { id: transaction.id, tenantId },
      });
      if (!current) throw new Error("M-Pesa transaction not found.");
      if (current.status === "MATCHED") return current;

      const plan = await resolveMpesaMatch(tx, tenantId, reconciledInput);
      if (!plan) {
        return tx.mpesaTransaction.update({
          where: { id: transaction.id },
          data: {
            matchNote: reconciledInput.accountReference
              ? "No safe open invoice allocation could absorb this amount."
              : "No account reference; match this receipt manually.",
            retryCount: { increment: 1 },
            nextRetryAt: reconciledInput.accountReference ? new Date(Date.now() + 15 * 60_000) : null,
          },
        });
      }

      const payments: Payment[] = [];
      for (const allocation of plan.allocations) {
        const invoice = await tx.invoice.findFirst({
          where: { id: allocation.invoiceId, tenantId },
          select: { currency: true },
        });
        if (!invoice) throw new Error("Invoice not found.");
        payments.push(await applyPayment(tx, tenantId, null, {
          studentId: plan.studentId,
          invoiceId: allocation.invoiceId,
          amountCents: allocation.amountCents,
          currency: invoice.currency,
          method: "MPESA",
          reference: reconciledInput.transId,
          notes:
            plan.allocations.length > 1
              ? `Auto-matched split allocation from M-Pesa callback ${reconciledInput.transId}`
              : "Auto-matched from M-Pesa callback",
        }));
      }
      const payment = payments[0];
      if (!payment) throw new Error("Could not create M-Pesa payment.");
      return tx.mpesaTransaction.update({
        where: { id: transaction.id },
        data: {
          status: "MATCHED",
          paymentId: payment.id,
          matchedAt: new Date(),
          matchNote: plan.allocations.length > 1
            ? `Automatically split across ${plan.allocations.length} invoices`
            : null,
          processingError: null,
          nextRetryAt: null,
        },
      });
    });
    return { transaction: matched, duplicate: false };
  } catch (error) {
    const note = error instanceof Error ? error.message.slice(0, 200) : "Auto-match failed.";
    const updated = await prisma.mpesaTransaction.update({
      where: { id: transaction.id },
      data: {
        matchNote: note,
        processingError: note,
        retryCount: { increment: 1 },
        nextRetryAt: new Date(Date.now() + 15 * 60_000),
      },
    });
    return { transaction: updated, duplicate: false };
  }
}

export async function listMpesaTransactions(
  tenantId: string,
  status?: string,
  take = 50,
) {
  return prisma.mpesaTransaction.findMany({
    where: { tenantId, ...(status ? { status } : {}) },
    orderBy: { createdAt: "desc" },
    take,
    include: {
      payment: {
        select: {
          id: true,
          receiptNo: true,
          invoice: {
            select: {
              id: true,
              invoiceNo: true,
              student: {
                select: { id: true, firstName: true, lastName: true, admissionNo: true },
              },
            },
          },
        },
      },
      matchedBy: { select: { firstName: true, lastName: true } },
    },
  });
}

export async function getMpesaSummary(tenantId: string) {
  const [unmatched, matched, ignored] = await Promise.all([
    prisma.mpesaTransaction.aggregate({
      where: { tenantId, status: "UNMATCHED" },
      _sum: { amountCents: true },
      _count: { _all: true },
    }),
    prisma.mpesaTransaction.aggregate({
      where: { tenantId, status: "MATCHED" },
      _sum: { amountCents: true },
      _count: { _all: true },
    }),
    prisma.mpesaTransaction.aggregate({
      where: { tenantId, status: "IGNORED" },
      _sum: { amountCents: true },
      _count: { _all: true },
    }),
  ]);

  return {
    unmatched: { count: unmatched._count._all, cents: unmatched._sum.amountCents ?? 0 },
    matched: { count: matched._count._all, cents: matched._sum.amountCents ?? 0 },
    ignored: { count: ignored._count._all, cents: ignored._sum.amountCents ?? 0 },
  };
}

export async function matchMpesaTransaction(
  tenantId: string,
  actorUserId: string,
  transactionId: string,
  input: { studentId: string; invoiceId: string },
) {
  return prisma.$transaction(async (tx) => {
    const mpesa = await tx.mpesaTransaction.findFirst({
      where: { id: transactionId, tenantId },
    });
    if (!mpesa) throw new Error("M-Pesa transaction not found.");
    if (mpesa.status === "MATCHED") throw new Error("This M-Pesa transaction is already matched.");

    const payment = await applyPayment(tx, tenantId, actorUserId, {
      studentId: input.studentId,
      invoiceId: input.invoiceId,
      amountCents: mpesa.amountCents,
      currency: mpesa.currency,
      method: "MPESA",
      reference: mpesa.transId,
      notes: `Matched from M-Pesa review (${mpesa.transId})`,
    });

    return tx.mpesaTransaction.update({
      where: { id: mpesa.id },
      data: {
        status: "MATCHED",
        paymentId: payment.id,
        matchedByUserId: actorUserId,
        matchedAt: new Date(),
        ignoreReason: null,
        matchNote: null,
      },
    });
  });
}

export async function ignoreMpesaTransaction(
  tenantId: string,
  actorUserId: string,
  transactionId: string,
  reason: string,
) {
  const result = await prisma.mpesaTransaction.updateMany({
    where: { id: transactionId, tenantId, status: { in: ["UNMATCHED", "IGNORED"] } },
    data: {
      status: "IGNORED",
      ignoreReason: reason,
      matchedByUserId: actorUserId,
      matchedAt: new Date(),
      matchNote: null,
    },
  });
  if (result.count === 0) throw new Error("This M-Pesa transaction can no longer be ignored.");
  return prisma.mpesaTransaction.findFirstOrThrow({ where: { id: transactionId, tenantId } });
}

export async function reverseMpesaTransaction(
  tenantId: string,
  actorUserId: string,
  transactionId: string,
  reason: string,
) {
  return prisma.$transaction(async (tx) => {
    const mpesa = await tx.mpesaTransaction.findFirst({
      where: { id: transactionId, tenantId },
    });
    if (!mpesa) throw new Error("M-Pesa transaction not found.");
    if (mpesa.status !== "MATCHED") {
      throw new Error("Only matched M-Pesa transactions can be reversed.");
    }

    const payments = await tx.payment.findMany({
      where: { tenantId, reference: mpesa.transId, method: "MPESA" },
      select: { id: true, amountCents: true, currency: true, invoiceId: true },
    });
    if (payments.length === 0) throw new Error("No M-Pesa payment is linked to this transaction.");

    for (const payment of payments) {
      const existing = await tx.paymentReversal.findUnique({
        where: { paymentId: payment.id },
      });
      if (existing) continue;

      await tx.paymentReversal.create({
        data: {
          tenantId,
          paymentId: payment.id,
          mpesaTransId: mpesa.transId,
          amountCents: payment.amountCents,
          currency: payment.currency,
          reason,
          reversedByUserId: actorUserId,
        },
      });

      if (payment.invoiceId) {
        const invoice = await tx.invoice.findFirst({
          where: { id: payment.invoiceId, tenantId },
          select: { id: true, paidCents: true, totalCents: true, status: true },
        });
        if (!invoice) throw new Error("Invoice not found.");
        const paidCents = Math.max(0, invoice.paidCents - payment.amountCents);
        await tx.invoice.update({
          where: { id: invoice.id },
          data: {
            paidCents,
            status: paidCents >= invoice.totalCents ? "PAID" : paidCents > 0 ? "PARTIAL" : "ISSUED",
          },
        });
      }

    }

    return tx.mpesaTransaction.update({
      where: { id: mpesa.id },
      data: {
        status: "REVERSED",
        matchNote: null,
        processingError: null,
        ignoreReason: reason,
        matchedAt: new Date(),
      },
    });
  });
}

export async function retryDueMpesaMatches(limit = 100) {
  const transactions = await prisma.mpesaTransaction.findMany({
    where: {
      status: "UNMATCHED",
      nextRetryAt: { lte: new Date(), not: null },
      retryCount: { lt: 10 },
    },
    orderBy: { nextRetryAt: "asc" },
    take: limit,
  });

  let processed = 0;
  let matched = 0;
  for (const transaction of transactions) {
    const input: NormalizedMpesaPayment = {
      transId: transaction.transId,
      amountCents: transaction.amountCents,
      accountReference: transaction.accountReference,
      msisdn: transaction.msisdn,
      transTime: transaction.transTime,
      rawPayload: transaction.rawPayload ?? "",
      checkoutRequestId: transaction.checkoutRequestId,
      merchantRequestId: transaction.merchantRequestId,
      providerStatus: transaction.providerStatus ?? "COMPLETED",
      shortCode: transaction.shortCode,
      source: transaction.checkoutRequestId ? "STK" : "C2B",
    };
    try {
      const result = await prisma.$transaction(async (tx) => {
        const plan = await resolveMpesaMatch(tx, transaction.tenantId, input);
        if (!plan) {
          await tx.mpesaTransaction.update({
            where: { id: transaction.id },
            data: {
              retryCount: { increment: 1 },
              nextRetryAt: new Date(Date.now() + 15 * 60_000),
              processingError: "No safe open invoice allocation could absorb this amount.",
            },
          });
          return false;
        }
        const payments: Payment[] = [];
        for (const allocation of plan.allocations) {
          const invoice = await tx.invoice.findFirst({
            where: { id: allocation.invoiceId, tenantId: transaction.tenantId },
            select: { currency: true },
          });
          if (!invoice) throw new Error("Invoice not found.");
          payments.push(await applyPayment(tx, transaction.tenantId, null, {
            studentId: plan.studentId,
            invoiceId: allocation.invoiceId,
            amountCents: allocation.amountCents,
            currency: invoice.currency,
            method: "MPESA",
            reference: transaction.transId,
            notes: "Matched by M-Pesa reconciliation retry",
          }));
        }
        await tx.mpesaTransaction.update({
          where: { id: transaction.id },
          data: {
            status: "MATCHED",
            paymentId: payments[0]?.id,
            matchedAt: new Date(),
            matchNote: plan.allocations.length > 1
              ? `Automatically split across ${plan.allocations.length} invoices`
              : null,
            processingError: null,
            nextRetryAt: null,
          },
        });
        return true;
      });
      processed += 1;
      if (result) matched += 1;
    } catch (error) {
      const note = error instanceof Error ? error.message.slice(0, 200) : "Retry failed.";
      await prisma.mpesaTransaction.update({
        where: { id: transaction.id },
        data: {
          retryCount: { increment: 1 },
          nextRetryAt: new Date(Date.now() + 15 * 60_000),
          processingError: note,
        },
      });
      processed += 1;
    }
  }
  return { processed, matched };
}

function formatCentsPlain(cents: number, currency: string): string {
  return `${currency} ${(cents / 100).toFixed(2)}`;
}

export async function listStudentOptions(tenantId: string) {
  return prisma.student.findMany({
    where: { tenantId, status: "active" },
    orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
    select: {
      id: true,
      firstName: true,
      lastName: true,
      admissionNo: true,
      schoolClass: { select: { name: true } },
    },
  });
}

export async function listActiveFeeItems(tenantId: string) {
  return prisma.feeItem.findMany({
    where: { tenantId, active: true },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      amountCents: true,
      schoolClass: { select: { name: true } },
      academicYear: { select: { name: true } },
    },
  });
}

export async function listOpenInvoices(tenantId: string) {
  return prisma.invoice.findMany({
    where: { tenantId, status: { in: ["ISSUED", "PARTIAL"] } },
    orderBy: { createdAt: "asc" },
    take: 200,
    select: {
      id: true,
      invoiceNo: true,
      totalCents: true,
      paidCents: true,
      student: { select: { id: true, firstName: true, lastName: true, admissionNo: true } },
    },
  });
}

export async function listPayments(tenantId: string, q = "") {
  const term = q.trim();
  return prisma.payment.findMany({
    where: {
      tenantId,
      ...(term
        ? {
            OR: [
              { receiptNo: { contains: term } },
              { reference: { contains: term } },
              { student: { firstName: { contains: term } } },
              { student: { lastName: { contains: term } } },
              { student: { admissionNo: { contains: term } } },
            ],
          }
        : {}),
    },
    orderBy: [{ paidAt: "desc" }, { createdAt: "desc" }],
    take: 100,
    include: {
      student: { select: { id: true, firstName: true, lastName: true, admissionNo: true } },
      invoice: { select: { id: true, invoiceNo: true } },
      receivedBy: { select: { firstName: true, lastName: true } },
    },
  });
}

export async function getFeeSummary(tenantId: string) {
  const [invoiceAgg, paymentAgg, recentPayments, feeItemCount, activeFeeItemCount, openInvoices] =
    await Promise.all([
      prisma.invoice.aggregate({
        where: { tenantId, status: { not: "VOID" } },
        _sum: { totalCents: true, paidCents: true },
        _count: { _all: true },
      }),
      prisma.payment.aggregate({
        where: { tenantId },
        _sum: { amountCents: true },
        _count: { _all: true },
      }),
      prisma.payment.findMany({
        where: { tenantId },
        orderBy: { paidAt: "desc" },
        take: 8,
        include: {
          student: { select: { id: true, firstName: true, lastName: true, admissionNo: true } },
          invoice: { select: { invoiceNo: true } },
        },
      }),
      prisma.feeItem.count({ where: { tenantId } }),
      prisma.feeItem.count({ where: { tenantId, active: true } }),
      prisma.invoice.findMany({
        where: { tenantId, status: { in: ["ISSUED", "PARTIAL"] } },
        orderBy: { createdAt: "asc" },
        take: 50,
        include: {
          student: { select: { id: true, firstName: true, lastName: true, admissionNo: true } },
        },
      }),
    ]);

  const invoiced = invoiceAgg._sum.totalCents ?? 0;
  const paid = invoiceAgg._sum.paidCents ?? 0;

  const openWithBalance = openInvoices
    .map((invoice) => ({ ...invoice, balanceCents: invoice.totalCents - invoice.paidCents }))
    .filter((invoice) => invoice.balanceCents > 0);
  const outstandingInvoices = [...openWithBalance]
    .sort((a, b) => b.balanceCents - a.balanceCents)
    .slice(0, 8);

  return {
    invoicedCents: invoiced,
    collectedCents: paid,
    outstandingCents: Math.max(0, invoiced - paid),
    invoiceCount: invoiceAgg._count._all,
    paymentCount: paymentAgg._count._all,
    feeItemCount,
    activeFeeItemCount,
    recentPayments,
    outstandingInvoices,
    openInvoiceCount: openWithBalance.length,
  };
}

export async function getStudentFeeStatement(tenantId: string, studentId: string) {
  const student = await prisma.student.findFirst({
    where: { id: studentId, tenantId },
    select: { id: true },
  });
  if (!student) return null;

  const [invoices, payments] = await Promise.all([
    prisma.invoice.findMany({
      where: { tenantId, studentId, status: { not: "VOID" } },
      orderBy: { createdAt: "desc" },
      select: { id: true, invoiceNo: true, status: true, totalCents: true, paidCents: true, currency: true, dueDate: true, createdAt: true },
    }),
    prisma.payment.findMany({
      where: { tenantId, studentId },
      orderBy: { paidAt: "desc" },
      select: { id: true, receiptNo: true, amountCents: true, currency: true, method: true, reference: true, paidAt: true, invoice: { select: { invoiceNo: true } } },
    }),
  ]);

  const invoicedCents = invoices.reduce((s, i) => s + i.totalCents, 0);
  const paidCents = invoices.reduce((s, i) => s + i.paidCents, 0);
  return { invoices, payments, invoicedCents, paidCents, balanceCents: Math.max(0, invoicedCents - paidCents) };
}
