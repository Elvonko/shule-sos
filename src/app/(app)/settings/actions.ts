"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requirePermission } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { getClientIp, getUserAgent } from "@/lib/request";
import { schoolMpesaSchema } from "@/lib/validators";
import type { FormState } from "@/lib/forms";

export async function saveSchoolMpesaAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const context = await requirePermission("settings:write");
  const parsed = schoolMpesaSchema.safeParse({
    enabled: formData.get("enabled"),
    shortCode: formData.get("shortCode"),
    consumerKey: formData.get("consumerKey"),
    consumerSecret: formData.get("consumerSecret"),
    passkey: formData.get("passkey"),
  });
  if (!parsed.success) {
    return {
      error: "Please fix the M-Pesa settings.",
      fieldErrors: z.flattenError(parsed.error).fieldErrors as Record<string, string[]>,
    };
  }

  try {
    const tenant = await prisma.tenant.findUnique({
      where: { id: context.tenant.id },
      select: {
        mpesaConsumerKey: true,
        mpesaConsumerSecret: true,
        mpesaPasskey: true,
      },
    });
    await prisma.tenant.update({
      where: { id: context.tenant.id },
      data: {
        mpesaEnabled: parsed.data.enabled,
        mpesaShortCode: parsed.data.shortCode,
        mpesaConsumerKey: parsed.data.consumerKey || tenant?.mpesaConsumerKey || null,
        mpesaConsumerSecret: parsed.data.consumerSecret || tenant?.mpesaConsumerSecret || null,
        mpesaPasskey: parsed.data.passkey || tenant?.mpesaPasskey || null,
      },
    });
    await audit({
      tenantId: context.tenant.id,
      actorUserId: context.session.user.id,
      action: "school.mpesa_settings_updated",
      entityType: "Tenant",
      entityId: context.tenant.id,
      summary: `${parsed.data.enabled ? "Enabled" : "Disabled"} M-Pesa for the school`,
      metadata: { shortCode: parsed.data.shortCode, enabled: parsed.data.enabled },
      ip: await getClientIp(),
      userAgent: await getUserAgent(),
    });
    revalidatePath("/settings");
    revalidatePath("/fees/reconciliation");
    return { saved: true };
  } catch (error) {
    console.error("[settings] M-Pesa settings failed", error);
    return { error: "Could not save M-Pesa settings." };
  }
}
