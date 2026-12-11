"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireSession } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { rateLimit, RATE_LIMITS } from "@/lib/rate-limit";
import { getClientIp, getUserAgent } from "@/lib/request";
import { audit } from "@/lib/audit";
import { createGuardian } from "@/lib/repositories/guardians";
import { guardianSchema } from "@/lib/validators";
import type { FormState } from "@/lib/forms";

function invalid(error: z.ZodError): FormState {
  return {
    error: "Please fix the highlighted fields.",
    fieldErrors: z.flattenError(error).fieldErrors as Record<string, string[]>,
  };
}

export async function createGuardianAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const context = await requireSession();
  if (!can(context.session.role, "guardians:write")) {
    return { error: "You do not have permission to add guardians." };
  }
  if (
    !rateLimit(
      `write:${context.session.user.id}`,
      RATE_LIMITS.writePerUser.limit,
      RATE_LIMITS.writePerUser.windowMs,
    ).ok
  ) {
    return { error: "Too many changes in a short time. Wait a minute and try again." };
  }

  const parsed = guardianSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error);

  try {
    const guardian = await createGuardian(context.tenant.id, parsed.data);
    await audit({
      tenantId: context.tenant.id,
      actorUserId: context.session.user.id,
      action: "guardian.create",
      entityType: "Guardian",
      entityId: guardian.id,
      summary: `Created guardian ${guardian.firstName} ${guardian.lastName} (${guardian.phone})`,
      ip: await getClientIp(),
      userAgent: await getUserAgent(),
    });
  } catch (error) {
    if (error instanceof Error) {
      if (
        error.message.includes("Unique constraint") ||
        error.message.includes("phone number already exists")
      ) {
        return { error: "A guardian with that phone number already exists in this school." };
      }
      if (error.message.startsWith("A guardian with that phone number")) {
        return { error: error.message };
      }
    }
    console.error("[guardians] create failed", error);
    return { error: "Could not save the guardian. Try again." };
  }

  revalidatePath("/guardians");
  revalidatePath("/dashboard");
  redirect("/guardians?saved=1");
}
