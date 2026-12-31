"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireSession } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { rateLimit, RATE_LIMITS } from "@/lib/rate-limit";
import { audit } from "@/lib/audit";
import { getClientIp, getUserAgent } from "@/lib/request";
import {
  ignoreMpesaTransaction,
  matchMpesaTransaction,
  reverseMpesaTransaction,
} from "@/lib/repositories/fees";
import { mpesaIgnoreSchema, mpesaMatchSchema, mpesaReverseSchema } from "@/lib/validators";
import { mpesaStkSchema } from "@/lib/validators";
import type { FormState } from "@/lib/forms";
import { initiateStkPush } from "@/lib/daraja";
import { prisma } from "@/lib/db";

function writeLimited(userId: string): boolean {
  return rateLimit(
    `write:${userId}`,
    RATE_LIMITS.writePerUser.limit,
    RATE_LIMITS.writePerUser.windowMs,
  ).ok;
}

function invalid(error: z.ZodError): FormState {
  return {
    error: "Please fix the highlighted fields.",
    fieldErrors: z.flattenError(error).fieldErrors as Record<string, string[]>,
  };
}

function safeMessage(error: unknown, fallback: string): string {
  if (error instanceof Error) {
    const known = [
      "M-Pesa transaction not found.",
      "This M-Pesa transaction is already matched.",
      "This M-Pesa transaction can no longer be ignored.",
      "Only matched M-Pesa transactions can be reversed.",
      "No M-Pesa payment is linked to this transaction.",
      "Student not found.",
      "Invoice not found.",
      "Invoice does not belong to this student.",
      "Cannot pay a void invoice.",
      "Invoice is already fully paid.",
      "Payment currency must match the invoice.",
      "Select an invoice for this payment.",
      "Could not generate a receipt number. Try again.",
    ];
    if (known.includes(error.message) || error.message.startsWith("Payment exceeds the balance due")) {
      return error.message;
    }
  }
  console.error("[mpesa] review action failed", error);
  return fallback;
}

export async function matchMpesaAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const context = await requireSession();
  if (!can(context.session.role, "payments:write")) {
    return { error: "You do not have permission to reconcile payments." };
  }
  if (!writeLimited(context.session.user.id)) {
    return { error: "Too many changes in a short time. Wait a minute and try again." };
  }

  const parsed = mpesaMatchSchema.safeParse({
    transactionId: formData.get("transactionId"),
    studentId: formData.get("studentId"),
    invoiceId: formData.get("invoiceId"),
  });
  if (!parsed.success) return invalid(parsed.error);

  try {
    const transaction = await matchMpesaTransaction(
      context.tenant.id,
      context.session.user.id,
      parsed.data.transactionId,
      { studentId: parsed.data.studentId, invoiceId: parsed.data.invoiceId },
    );

    await audit({
      tenantId: context.tenant.id,
      actorUserId: context.session.user.id,
      action: "mpesa.match",
      entityType: "MpesaTransaction",
      entityId: transaction.id,
      summary: `Matched M-Pesa receipt ${transaction.transId} to an invoice`,
      metadata: {
        transId: transaction.transId,
        studentId: parsed.data.studentId,
        invoiceId: parsed.data.invoiceId,
        paymentId: transaction.paymentId,
      },
      ip: await getClientIp(),
      userAgent: await getUserAgent(),
    });

    revalidatePath("/fees");
    revalidatePath("/fees/reconciliation");
    revalidatePath("/fees/invoices");
    revalidatePath(`/fees/invoices/${parsed.data.invoiceId}`);
    revalidatePath("/fees/payments");
    revalidatePath(`/fees/students/${parsed.data.studentId}`);
    revalidatePath(`/students/${parsed.data.studentId}`);
    revalidatePath("/dashboard");
    return { saved: true };
  } catch (error) {
    return { error: safeMessage(error, "Could not match the receipt. Try again.") };
  }
}

export async function ignoreMpesaAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const context = await requireSession();
  if (!can(context.session.role, "payments:write")) {
    return { error: "You do not have permission to reconcile payments." };
  }
  if (!writeLimited(context.session.user.id)) {
    return { error: "Too many changes in a short time. Wait a minute and try again." };
  }

  const parsed = mpesaIgnoreSchema.safeParse({
    transactionId: formData.get("transactionId"),
    reason: formData.get("reason"),
  });
  if (!parsed.success) return invalid(parsed.error);

  try {
    const transaction = await ignoreMpesaTransaction(
      context.tenant.id,
      context.session.user.id,
      parsed.data.transactionId,
      parsed.data.reason,
    );

    await audit({
      tenantId: context.tenant.id,
      actorUserId: context.session.user.id,
      action: "mpesa.ignore",
      entityType: "MpesaTransaction",
      entityId: transaction.id,
      summary: `Ignored M-Pesa receipt ${transaction.transId}: ${parsed.data.reason}`,
      metadata: { transId: transaction.transId, reason: parsed.data.reason },
      ip: await getClientIp(),
      userAgent: await getUserAgent(),
    });

    revalidatePath("/fees");
    revalidatePath("/fees/reconciliation");
    return { saved: true };
  } catch (error) {
    return { error: safeMessage(error, "Could not ignore the receipt. Try again.") };
  }
}

export async function reverseMpesaAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const context = await requireSession();
  if (!can(context.session.role, "payments:write")) {
    return { error: "You do not have permission to reverse payments." };
  }
  if (!writeLimited(context.session.user.id)) {
    return { error: "Too many changes in a short time. Wait a minute and try again." };
  }

  const parsed = mpesaReverseSchema.safeParse({
    transactionId: formData.get("transactionId"),
    reason: formData.get("reason"),
  });
  if (!parsed.success) return invalid(parsed.error);

  try {
    const transaction = await reverseMpesaTransaction(
      context.tenant.id,
      context.session.user.id,
      parsed.data.transactionId,
      parsed.data.reason,
    );
    await audit({
      tenantId: context.tenant.id,
      actorUserId: context.session.user.id,
      action: "mpesa.reverse",
      entityType: "MpesaTransaction",
      entityId: transaction.id,
      summary: `Reversed M-Pesa receipt ${transaction.transId}`,
      metadata: { transId: transaction.transId, reason: parsed.data.reason },
      ip: await getClientIp(),
      userAgent: await getUserAgent(),
    });
    revalidatePath("/fees");
    revalidatePath("/fees/reconciliation");
    revalidatePath("/fees/invoices");
    revalidatePath("/fees/payments");
    revalidatePath("/dashboard");
    return { saved: true };
  } catch (error) {
    return { error: safeMessage(error, "Could not reverse the receipt. Try again.") };
  }
}

export async function initiateMpesaStkAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const context = await requireSession();
  if (!can(context.session.role, "payments:write")) {
    return { error: "You do not have permission to initiate M-Pesa payments." };
  }
  if (!writeLimited(context.session.user.id)) {
    return { error: "Too many changes in a short time. Wait a minute and try again." };
  }

  const parsed = mpesaStkSchema.safeParse({
    studentId: formData.get("studentId"),
    invoiceId: formData.get("invoiceId"),
    phone: formData.get("phone"),
    amount: formData.get("amount"),
  });
  if (!parsed.success) return invalid(parsed.error);

  const invoice = await prisma.invoice.findFirst({
    where: { id: parsed.data.invoiceId, tenantId: context.tenant.id, studentId: parsed.data.studentId },
  });
  if (!invoice) return { error: "Invoice not found." };
  if (invoice.status === "VOID" || invoice.status === "PAID") {
    return { error: "This invoice cannot accept another payment." };
  }
  const balance = invoice.totalCents - invoice.paidCents;
  if (parsed.data.amount > balance) {
    return { error: `Payment exceeds the balance due (${balance / 100}).` };
  }

  const digits = parsed.data.phone.replace(/\D/g, "");
  const phone = digits.startsWith("254") ? digits : `254${digits.replace(/^0/, "")}`;
  try {
    const mpesa = await prisma.tenant.findUniqueOrThrow({
      where: { id: context.tenant.id },
      select: {
        mpesaEnabled: true,
        mpesaShortCode: true,
        mpesaConsumerKey: true,
        mpesaConsumerSecret: true,
        mpesaPasskey: true,
      },
    });
    if (
      !mpesa.mpesaEnabled ||
      !mpesa.mpesaShortCode ||
      !mpesa.mpesaConsumerKey ||
      !mpesa.mpesaConsumerSecret ||
      !mpesa.mpesaPasskey
    ) {
      return { error: "Configure this school's M-Pesa PayBill settings before initiating STK Push." };
    }
    const result = await initiateStkPush({
      phone,
      amountCents: parsed.data.amount,
      accountReference: invoice.invoiceNo,
      description: `Fees ${invoice.invoiceNo}`,
      tenantMpesa: {
        shortCode: mpesa.mpesaShortCode,
        consumerKey: mpesa.mpesaConsumerKey,
        consumerSecret: mpesa.mpesaConsumerSecret,
        passkey: mpesa.mpesaPasskey,
      },
    });
    await prisma.mpesaStkRequest.create({
      data: {
        tenantId: context.tenant.id,
        studentId: parsed.data.studentId,
        invoiceId: invoice.id,
        checkoutRequestId: result.checkoutRequestId,
        merchantRequestId: result.merchantRequestId,
        amountCents: parsed.data.amount,
        phone,
        accountReference: invoice.invoiceNo,
        shortCode: mpesa.mpesaShortCode,
      },
    });
    await audit({
      tenantId: context.tenant.id,
      actorUserId: context.session.user.id,
      action: "mpesa.stk_initiated",
      entityType: "Invoice",
      entityId: invoice.id,
      summary: `Initiated M-Pesa STK Push for invoice ${invoice.invoiceNo}`,
      metadata: {
        studentId: parsed.data.studentId,
        invoiceId: invoice.id,
        amountCents: parsed.data.amount,
        merchantRequestId: result.merchantRequestId,
        checkoutRequestId: result.checkoutRequestId,
      },
      ip: await getClientIp(),
      userAgent: await getUserAgent(),
    });
    return { saved: true };
  } catch (error) {
    console.error("[mpesa] STK initiation failed", error);
    return { error: error instanceof Error ? error.message : "Could not initiate M-Pesa payment." };
  }
}
