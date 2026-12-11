"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireSession } from "@/lib/auth";
import { can, type Permission } from "@/lib/rbac";
import { rateLimit, RATE_LIMITS } from "@/lib/rate-limit";
import { getClientIp, getUserAgent } from "@/lib/request";
import { audit } from "@/lib/audit";
import {
  recordCapitationDisbursement,
  saveCapitationRate,
  setSchoolCategory,
} from "@/lib/repositories/capitation";
import {
  capitationDisbursementSchema,
  capitationRateSchema,
  schoolCategorySchema,
} from "@/lib/validators";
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
      "Capitation is only available for public schools.",
      "Academic year not found.",
      "Unknown school level.",
      "Unknown term.",
      "A disbursement with that reference already exists.",
      "A disbursement date cannot be in the future.",
      "Amount must be greater than zero.",
    ];
    if (known.includes(error.message)) return error.message;
  }
  console.error("[capitation] action failed", error);
  return fallback;
}

export async function saveCapitationRateAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const context = await contextFor("capitation:write");
  if (!context) return { error: "You do not have permission to manage capitation." };
  if (!writeLimited(context.session.user.id)) {
    return { error: "Too many changes in a short time. Wait a minute and try again." };
  }

  const parsed = capitationRateSchema.safeParse({
    academicYearId: formData.get("academicYearId"),
    level: formData.get("level"),
    amount: formData.get("amount"),
    notes: formData.get("notes") || undefined,
  });
  if (!parsed.success) return invalid(parsed.error);

  try {
    const result = await saveCapitationRate(context.tenant.id, context.session.user.id, parsed.data);
    await audit({
      tenantId: context.tenant.id,
      actorUserId: context.session.user.id,
      action: "capitation.rate.save",
      entityType: "CapitationRate",
      entityId: result.rate.id,
      summary: `Set ${result.levelLabel} capitation for ${result.academicYearName} to ${context.tenant.currency} ${(result.rate.amountCentsPerLearner / 100).toFixed(2)} per learner`,
      metadata: {
        level: parsed.data.level,
        academicYearId: parsed.data.academicYearId,
        amountCentsPerLearner: result.rate.amountCentsPerLearner,
        previousCents: result.previousCents,
      },
      ip: await getClientIp(),
      userAgent: await getUserAgent(),
    });
  } catch (error) {
    return { error: safeMessage(error, "Could not save the capitation rate. Try again.") };
  }

  revalidatePath("/capitation");
  revalidatePath("/dashboard");
  return { saved: true };
}

export async function recordCapitationDisbursementAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const context = await contextFor("capitation:write");
  if (!context) return { error: "You do not have permission to record capitation." };
  if (!writeLimited(context.session.user.id)) {
    return { error: "Too many changes in a short time. Wait a minute and try again." };
  }

  const parsed = capitationDisbursementSchema.safeParse({
    academicYearId: formData.get("academicYearId"),
    level: formData.get("level"),
    term: formData.get("term") || undefined,
    amount: formData.get("amount"),
    receivedAt: formData.get("receivedAt"),
    reference: formData.get("reference"),
    notes: formData.get("notes") || undefined,
  });
  if (!parsed.success) return invalid(parsed.error);

  try {
    const result = await recordCapitationDisbursement(
      context.tenant.id,
      context.session.user.id,
      parsed.data,
    );
    await audit({
      tenantId: context.tenant.id,
      actorUserId: context.session.user.id,
      action: "capitation.disbursement.record",
      entityType: "CapitationDisbursement",
      entityId: result.disbursement.id,
      summary: `Recorded capitation disbursement ${result.disbursement.reference} for ${result.academicYearName} (${context.tenant.currency} ${(result.disbursement.amountCents / 100).toFixed(2)})`,
      metadata: {
        level: result.disbursement.level,
        term: result.disbursement.term,
        amountCents: result.disbursement.amountCents,
        reference: result.disbursement.reference,
        receivedAt: result.disbursement.receivedAt.toISOString(),
      },
      ip: await getClientIp(),
      userAgent: await getUserAgent(),
    });
  } catch (error) {
    return { error: safeMessage(error, "Could not record the disbursement. Try again.") };
  }

  revalidatePath("/capitation");
  revalidatePath("/dashboard");
  return { saved: true };
}

export async function setSchoolCategoryAction(formData: FormData): Promise<void> {
  const context = await contextFor("settings:write");
  if (!context) return;
  if (!writeLimited(context.session.user.id)) return;

  const parsed = schoolCategorySchema.safeParse({
    schoolCategory: formData.get("schoolCategory"),
  });
  if (!parsed.success) return;

  try {
    const result = await setSchoolCategory(context.tenant.id, parsed.data.schoolCategory);
    if (result.changed) {
      await audit({
        tenantId: context.tenant.id,
        actorUserId: context.session.user.id,
        action: "school.category.change",
        entityType: "Tenant",
        entityId: context.tenant.id,
        summary: `Changed school category from ${result.before} to ${parsed.data.schoolCategory}`,
        metadata: { before: result.before, after: parsed.data.schoolCategory },
        ip: await getClientIp(),
        userAgent: await getUserAgent(),
      });
    }
  } catch (error) {
    console.error("[capitation] category change failed", error);
    return;
  }

  revalidatePath("/capitation");
  revalidatePath("/dashboard");
}
