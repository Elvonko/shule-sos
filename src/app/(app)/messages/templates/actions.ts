"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireSession } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { rateLimit, RATE_LIMITS } from "@/lib/rate-limit";
import { audit } from "@/lib/audit";
import { getClientIp, getUserAgent } from "@/lib/request";
import { whatsappTemplateSchema } from "@/lib/validators";
import {
  createWhatsAppTemplate,
  setWhatsAppTemplateActive,
} from "@/lib/repositories/messages";
import type { FormState } from "@/lib/forms";

function throttled(userId: string): boolean {
  return !rateLimit(
    `write:${userId}`,
    RATE_LIMITS.writePerUser.limit,
    RATE_LIMITS.writePerUser.windowMs,
  ).ok;
}

export async function createWhatsAppTemplateAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const context = await requireSession();
  if (!can(context.session.role, "messages:approve")) {
    return { error: "You do not have permission to register WhatsApp templates." };
  }
  if (throttled(context.session.user.id)) {
    return { error: "Too many changes in a short time. Wait a minute and try again." };
  }

  const parsed = whatsappTemplateSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return {
      error: "Please fix the highlighted fields.",
      fieldErrors: z.flattenError(parsed.error).fieldErrors as Record<string, string[]>,
    };
  }

  const labels = parsed.data.parameterLabels
    .split(/\r?\n/)
    .map((label) => label.trim())
    .filter(Boolean);

  let templateId: string;
  try {
    const template = await createWhatsAppTemplate(context.tenant.id, {
      name: parsed.data.name,
      language: parsed.data.language,
      category: parsed.data.category,
      bodyPreview: parsed.data.bodyPreview,
      parameterLabels: labels,
      contentSid: parsed.data.contentSid,
    });
    templateId = template.id;
  } catch (error) {
    if (error instanceof Error && error.message.includes("already exists")) {
      return { error: error.message };
    }
    console.error("[messages] template create failed", error);
    return { error: "Could not save the template. Try again." };
  }

  await audit({
    tenantId: context.tenant.id,
    actorUserId: context.session.user.id,
    action: "message.template_created",
    entityType: "WhatsAppTemplate",
    entityId: templateId,
    summary: `Registered WhatsApp template ${parsed.data.name} (${parsed.data.language})`,
    metadata: { labels: labels.length, category: parsed.data.category },
    ip: await getClientIp(),
    userAgent: await getUserAgent(),
  });

  revalidatePath("/messages/templates");
  revalidatePath("/messages/new");
  return { saved: true };
}

export async function toggleWhatsAppTemplateAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const context = await requireSession();
  if (!can(context.session.role, "messages:approve")) {
    return { error: "You do not have permission to change WhatsApp templates." };
  }
  if (throttled(context.session.user.id)) {
    return { error: "Too many changes in a short time. Wait a minute and try again." };
  }

  const templateId = String(formData.get("templateId") ?? "").trim();
  if (!templateId) return { error: "Template is missing." };
  const isActive = String(formData.get("isActive") ?? "") === "1";

  try {
    await setWhatsAppTemplateActive(context.tenant.id, templateId, isActive);
  } catch (error) {
    if (error instanceof Error && error.message.includes("not found")) {
      return { error: error.message };
    }
    console.error("[messages] template toggle failed", error);
    return { error: "Could not update the template. Try again." };
  }

  await audit({
    tenantId: context.tenant.id,
    actorUserId: context.session.user.id,
    action: "message.template_toggled",
    entityType: "WhatsAppTemplate",
    entityId: templateId,
    summary: `${isActive ? "Activated" : "Paused"} WhatsApp template ${templateId}`,
    metadata: { isActive },
    ip: await getClientIp(),
    userAgent: await getUserAgent(),
  });

  revalidatePath("/messages/templates");
  revalidatePath("/messages/new");
  return { saved: true };
}

/** Plain form entry point for the pause/activate button. */
export async function toggleWhatsAppTemplateFormAction(formData: FormData): Promise<void> {
  await toggleWhatsAppTemplateAction({}, formData);
}
