"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireSession } from "@/lib/auth";
import { can, type Permission } from "@/lib/rbac";
import { rateLimit, RATE_LIMITS } from "@/lib/rate-limit";
import { getClientIp, getUserAgent } from "@/lib/request";
import { audit } from "@/lib/audit";
import {
  createFeeItem,
  createInvoice,
  recordPayment,
  setFeeItemActive,
  voidInvoice,
} from "@/lib/repositories/fees";
import { prisma } from "@/lib/db";
import { feeItemSchema, invoiceSchema, paymentSchema } from "@/lib/validators";
import type { FormState } from "@/lib/forms";

async function contextFor(permission: Permission) {
  const context = await requireSession();
  if (!can(context.session.role, permission)) return null;
  return context;
}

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
      "Academic year not found.",
      "Class not found.",
      "Student not found.",
      "Invoice not found.",
      "Invoice is already void.",
      "Cannot void an invoice that has payments. Record a reversal instead.",
      "Invoice does not belong to this student.",
      "Cannot pay a void invoice.",
      "Invoice is already fully paid.",
      "Select an invoice for this payment.",
      "Payment currency must match the invoice.",
      "One or more fee items were not found.",
      "Invoice total must be greater than zero.",
      "A fee item with that name and scope already exists.",
      "Could not generate an invoice number. Try again.",
      "Could not generate a receipt number. Try again.",
    ];
    if (known.includes(error.message) || error.message.startsWith("Payment exceeds the balance due")) {
      return error.message;
    }
    if (error.message.includes("Unique constraint")) {
      return "A record with these details already exists.";
    }
  }
  console.error("[fees] action failed", error);
  return fallback;
}

export async function createFeeItemAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const context = await contextFor("fees:write");
  if (!context) return { error: "You do not have permission to manage fee items." };
  if (!writeLimited(context.session.user.id)) {
    return { error: "Too many changes in a short time. Wait a minute and try again." };
  }

  const parsed = feeItemSchema.safeParse({
    name: formData.get("name"),
    amount: formData.get("amount"),
    currency: context.tenant.currency,
    academicYearId: formData.get("academicYearId") || undefined,
    schoolClassId: formData.get("schoolClassId") || undefined,
  });
  if (!parsed.success) return invalid(parsed.error);

  try {
    const item = await createFeeItem(context.tenant.id, {
      ...parsed.data,
      amountCents: parsed.data.amount,
    });
    await audit({
      tenantId: context.tenant.id,
      actorUserId: context.session.user.id,
      action: "fee_item.create",
      entityType: "FeeItem",
      entityId: item.id,
      summary: `Created fee item ${item.name} (${context.tenant.currency} ${(item.amountCents / 100).toFixed(2)})`,
      ip: await getClientIp(),
      userAgent: await getUserAgent(),
    });
  } catch (error) {
    return { error: safeMessage(error, "Could not save the fee item. Try again.") };
  }

  revalidatePath("/fees");
  revalidatePath("/fees/items");
  return { saved: true };
}

export async function toggleFeeItemAction(formData: FormData): Promise<void> {
  const context = await contextFor("fees:write");
  if (!context) return;
  const id = String(formData.get("id") ?? "");
  const active = String(formData.get("active") ?? "") === "true";
  if (!id) return;

  try {
    await setFeeItemActive(context.tenant.id, id, active);
    await audit({
      tenantId: context.tenant.id,
      actorUserId: context.session.user.id,
      action: active ? "fee_item.activate" : "fee_item.deactivate",
      entityType: "FeeItem",
      entityId: id,
      summary: active ? "Activated a fee item" : "Deactivated a fee item",
      ip: await getClientIp(),
      userAgent: await getUserAgent(),
    });
  } catch (error) {
    console.error("[fees] toggle failed", error);
  }

  revalidatePath("/fees");
  revalidatePath("/fees/items");
}

export async function createInvoiceAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const context = await contextFor("fees:write");
  if (!context) return { error: "You do not have permission to create invoices." };
  if (!writeLimited(context.session.user.id)) {
    return { error: "Too many changes in a short time. Wait a minute and try again." };
  }

  const raw = {
    studentId: formData.get("studentId"),
    academicYearId: formData.get("academicYearId") || undefined,
    dueDate: formData.get("dueDate") || undefined,
    notes: formData.get("notes") || undefined,
    feeItemIds: formData.getAll("feeItemIds").map(String).filter(Boolean),
    customDescription: formData.get("customDescription") || undefined,
    customAmount: formData.get("customAmount") || undefined,
  };

  const parsed = invoiceSchema.safeParse(raw);
  if (!parsed.success) return invalid(parsed.error);

  // Resolve selected fee items (tenant-scoped) into lines.
  const selectedItems = parsed.data.feeItemIds.length
    ? await prisma.feeItem.findMany({
        where: { tenantId: context.tenant.id, id: { in: parsed.data.feeItemIds }, active: true },
        select: { id: true, name: true, amountCents: true },
      })
    : [];

  if (selectedItems.length !== parsed.data.feeItemIds.length) {
    return { error: "One or more selected fee items are unavailable. Refresh and try again." };
  }

  const lines: Array<{
    feeItemId?: string;
    description: string;
    quantity: number;
    amountCents: number;
  }> = selectedItems.map((item) => ({
    feeItemId: item.id,
    description: item.name,
    quantity: 1,
    amountCents: item.amountCents,
  }));

  if (parsed.data.customDescription && typeof parsed.data.customAmount === "number") {
    lines.push({
      description: parsed.data.customDescription,
      quantity: 1,
      amountCents: parsed.data.customAmount,
    });
  }

  let invoiceId: string;
  try {
    const invoice = await createInvoice(context.tenant.id, {
      studentId: parsed.data.studentId,
      academicYearId: parsed.data.academicYearId,
      dueDate: parsed.data.dueDate,
      notes: parsed.data.notes,
      currency: context.tenant.currency,
      lines: lines.map((l) => ({
        feeItemId: l.feeItemId || undefined,
        description: l.description,
        quantity: l.quantity,
        amountCents: l.amountCents,
      })),
    });
    invoiceId = invoice.id;
    await audit({
      tenantId: context.tenant.id,
      actorUserId: context.session.user.id,
      action: "invoice.create",
      entityType: "Invoice",
      entityId: invoice.id,
      summary: `Issued invoice ${invoice.invoiceNo} for ${context.tenant.currency} ${(invoice.totalCents / 100).toFixed(2)}`,
      metadata: { studentId: invoice.studentId, totalCents: invoice.totalCents },
      ip: await getClientIp(),
      userAgent: await getUserAgent(),
    });
  } catch (error) {
    return { error: safeMessage(error, "Could not create the invoice. Try again.") };
  }

  revalidatePath("/fees");
  revalidatePath("/fees/invoices");
  revalidatePath(`/students/${parsed.data.studentId}`);
  redirect(`/fees/invoices/${invoiceId}`);
}

export async function voidInvoiceAction(formData: FormData): Promise<void> {
  const context = await contextFor("fees:write");
  if (!context) return;
  const id = String(formData.get("id") ?? "");
  if (!id) return;

  try {
    const invoice = await voidInvoice(context.tenant.id, id);
    await audit({
      tenantId: context.tenant.id,
      actorUserId: context.session.user.id,
      action: "invoice.void",
      entityType: "Invoice",
      entityId: id,
      summary: `Voided invoice ${invoice.invoiceNo}`,
      ip: await getClientIp(),
      userAgent: await getUserAgent(),
    });
    revalidatePath("/fees");
    revalidatePath("/fees/invoices");
    revalidatePath(`/fees/invoices/${id}`);
  } catch (error) {
    console.error("[fees] void failed", error);
  }
}

export async function recordPaymentAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const context = await contextFor("payments:write");
  if (!context) return { error: "You do not have permission to record payments." };
  if (!writeLimited(context.session.user.id)) {
    return { error: "Too many changes in a short time. Wait a minute and try again." };
  }

  const parsed = paymentSchema.safeParse({
    studentId: formData.get("studentId"),
    invoiceId: formData.get("invoiceId") || undefined,
    amount: formData.get("amount"),
    method: formData.get("method"),
    reference: formData.get("reference") || undefined,
    paidAt: formData.get("paidAt") || undefined,
    notes: formData.get("notes") || undefined,
  });
  if (!parsed.success) return invalid(parsed.error);

  try {
    const payment = await recordPayment(context.tenant.id, context.session.user.id, {
      studentId: parsed.data.studentId,
      invoiceId: parsed.data.invoiceId,
      amountCents: parsed.data.amount,
      currency: context.tenant.currency,
      method: parsed.data.method,
      reference: parsed.data.reference,
      paidAt: parsed.data.paidAt,
      notes: parsed.data.notes,
    });

    await audit({
      tenantId: context.tenant.id,
      actorUserId: context.session.user.id,
      action: "payment.record",
      entityType: "Payment",
      entityId: payment.id,
      summary: `Recorded payment ${payment.receiptNo} (${context.tenant.currency} ${(payment.amountCents / 100).toFixed(2)}, ${payment.method})`,
      metadata: {
        studentId: payment.studentId,
        invoiceId: payment.invoiceId,
        amountCents: payment.amountCents,
        method: payment.method,
        reference: payment.reference,
      },
      ip: await getClientIp(),
      userAgent: await getUserAgent(),
    });
  } catch (error) {
    return { error: safeMessage(error, "Could not record the payment. Try again.") };
  }

  revalidatePath("/fees");
  revalidatePath("/fees/invoices");
  revalidatePath("/fees/payments");
  if (parsed.data.invoiceId) revalidatePath(`/fees/invoices/${parsed.data.invoiceId}`);
  revalidatePath(`/students/${parsed.data.studentId}`);
  revalidatePath("/dashboard");
  return { saved: true };
}
