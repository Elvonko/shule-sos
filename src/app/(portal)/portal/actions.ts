"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireSession } from "@/lib/auth";
import { rateLimit, RATE_LIMITS } from "@/lib/rate-limit";
import { audit } from "@/lib/audit";
import { getClientIp, getUserAgent } from "@/lib/request";
import { guardianMessagingPreferencesSchema } from "@/lib/validators";
import { updateGuardianMessagingPreferences } from "@/lib/repositories/guardians";
import { getPortalGuardian, markPortalMessageRead } from "@/lib/repositories/portal";
import { destroySession } from "@/lib/session";

export type PortalMessagingPreferencesState = {
  error?: string;
  fieldErrors?: Record<string, string[]>;
  saved?: boolean;
};

export async function signOutPortalAction(): Promise<void> {
  await destroySession();
  redirect("/login");
}

export async function markMessageReadAction(messageId: string): Promise<void> {
  const { tenant, session } = await requireSession();
  if (session.role !== "PARENT") return;

  const guardian = await getPortalGuardian(tenant.id, session.user.id);
  if (!guardian) return;

  const marked = await markPortalMessageRead(
    tenant.id,
    guardian.id,
    session.user.id,
    messageId,
  );
  if (marked) {
    revalidatePath("/portal");
    revalidatePath("/portal/messages");
  }
}

export async function updatePortalMessagingPreferencesAction(
  _prev: PortalMessagingPreferencesState,
  formData: FormData,
): Promise<PortalMessagingPreferencesState> {
  const { tenant, session } = await requireSession();
  if (session.role !== "PARENT") {
    return { error: "Only a parent account can change these preferences." };
  }
  if (
    !rateLimit(
      `write:${session.user.id}`,
      RATE_LIMITS.writePerUser.limit,
      RATE_LIMITS.writePerUser.windowMs,
    ).ok
  ) {
    return { error: "Too many changes in a short time. Wait a minute and try again." };
  }

  const guardian = await getPortalGuardian(tenant.id, session.user.id);
  if (!guardian) return { error: "Your guardian record is not linked." };

  const parsed = guardianMessagingPreferencesSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return {
      error: "Check the preferences and try again.",
      fieldErrors: z.flattenError(parsed.error).fieldErrors as Record<string, string[]>,
    };
  }

  try {
    await updateGuardianMessagingPreferences(tenant.id, guardian.id, parsed.data);
  } catch (error) {
    if (error instanceof Error && error.message.includes("not found")) {
      return { error: error.message };
    }
    console.error("[portal] messaging preferences failed", error);
    return { error: "Could not save your preferences. Try again." };
  }

  await audit({
    tenantId: tenant.id,
    actorUserId: session.user.id,
    action: "guardian.messaging_preferences_updated",
    entityType: "Guardian",
    entityId: guardian.id,
    summary: "Parent updated their SMS and WhatsApp preferences",
    metadata: {
      smsOptOut: parsed.data.smsOptOut,
      whatsappOptOut: parsed.data.whatsappOptOut,
      source: "parent_portal",
    },
    ip: await getClientIp(),
    userAgent: await getUserAgent(),
  });

  revalidatePath("/portal/settings");
  revalidatePath("/portal");
  return { saved: true };
}
