"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireSession } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { rateLimit, RATE_LIMITS } from "@/lib/rate-limit";
import { currentOrigin, getClientIp, getUserAgent } from "@/lib/request";
import { audit } from "@/lib/audit";
import {
  guardianInviteSchema,
  guardianMessagingPreferencesSchema,
} from "@/lib/validators";
import {
  createGuardianInvite,
  revokeGuardianAccess,
} from "@/lib/portal-invite";
import { updateGuardianMessagingPreferences } from "@/lib/repositories/guardians";

export type InviteState = {
  error?: string;
  fieldErrors?: Record<string, string[]>;
  inviteUrl?: string;
  expiresAt?: string;
};

export type RevokeState = {
  error?: string;
  revoked?: boolean;
};

export type MessagingPreferencesState = {
  error?: string;
  fieldErrors?: Record<string, string[]>;
  saved?: boolean;
};

export async function inviteGuardianAction(
  _prev: InviteState,
  formData: FormData,
): Promise<InviteState> {
  const context = await requireSession();
  if (!can(context.session.role, "portal:manage")) {
    return { error: "You do not have permission to manage portal access." };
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

  const parsed = guardianInviteSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return {
      error: "Check the email address and try again.",
      fieldErrors: z.flattenError(parsed.error).fieldErrors as Record<string, string[]>,
    };
  }

  try {
    const invite = await createGuardianInvite({
      tenantId: context.tenant.id,
      guardianId: parsed.data.guardianId,
      email: parsed.data.email,
      invitedByUserId: context.session.user.id,
    });

    const origin = await currentOrigin();
    const inviteUrl = `${origin}/portal/accept?tenant=${encodeURIComponent(
      context.tenant.slug,
    )}&token=${encodeURIComponent(invite.token)}`;

    const ip = await getClientIp();
    const userAgent = await getUserAgent();
    await audit({
      tenantId: context.tenant.id,
      actorUserId: context.session.user.id,
      action: "portal.invite_created",
      entityType: "GuardianInvite",
      entityId: invite.inviteId,
      summary: `Invited guardian ${parsed.data.guardianId} to the parent portal`,
      metadata: { email: parsed.data.email },
      ip,
      userAgent,
    });

    revalidatePath(`/guardians/${parsed.data.guardianId}`);

    return {
      inviteUrl,
      expiresAt: invite.expiresAt.toISOString(),
    };
  } catch (error) {
    if (error instanceof Error) {
      if (
        error.message.includes("already has portal access") ||
        error.message.includes("already exists") ||
        error.message.includes("not found")
      ) {
        return { error: error.message };
      }
    }
    console.error("[portal] invite failed", error);
    return { error: "Could not create the invitation. Try again." };
  }
}

export async function updateGuardianMessagingPreferencesAction(
  _prev: MessagingPreferencesState,
  formData: FormData,
): Promise<MessagingPreferencesState> {
  const context = await requireSession();
  if (!can(context.session.role, "portal:manage")) {
    return { error: "You do not have permission to change message preferences." };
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

  const guardianId = String(formData.get("guardianId") ?? "").trim();
  if (!guardianId) return { error: "Guardian is missing." };

  const parsed = guardianMessagingPreferencesSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return {
      error: "Check the message preferences and try again.",
      fieldErrors: z.flattenError(parsed.error).fieldErrors as Record<string, string[]>,
    };
  }

  try {
    await updateGuardianMessagingPreferences(context.tenant.id, guardianId, parsed.data);
  } catch (error) {
    if (error instanceof Error && error.message.includes("not found")) {
      return { error: error.message };
    }
    console.error("[guardians] messaging preferences failed", error);
    return { error: "Could not save the message preferences. Try again." };
  }

  await audit({
    tenantId: context.tenant.id,
    actorUserId: context.session.user.id,
    action: "guardian.messaging_preferences_updated",
    entityType: "Guardian",
    entityId: guardianId,
    summary: `Updated message opt-outs for guardian ${guardianId}`,
    metadata: {
      smsOptOut: parsed.data.smsOptOut,
      whatsappOptOut: parsed.data.whatsappOptOut,
    },
    ip: await getClientIp(),
    userAgent: await getUserAgent(),
  });

  revalidatePath(`/guardians/${guardianId}`);
  return { saved: true };
}

export async function revokePortalAccessAction(
  _prev: RevokeState,
  formData: FormData,
): Promise<RevokeState> {
  const context = await requireSession();
  if (!can(context.session.role, "portal:manage")) {
    return { error: "You do not have permission to manage portal access." };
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

  const guardianId = String(formData.get("guardianId") ?? "").trim();
  if (!guardianId) return { error: "Guardian is missing." };

  try {
    const guardian = await revokeGuardianAccess(context.tenant.id, guardianId);

    await audit({
      tenantId: context.tenant.id,
      actorUserId: context.session.user.id,
      action: "portal.access_revoked",
      entityType: "Guardian",
      entityId: guardianId,
      summary: `Revoked portal access for guardian ${guardianId}`,
      ip: await getClientIp(),
      userAgent: await getUserAgent(),
    });

    revalidatePath(`/guardians/${guardianId}`);
    revalidatePath("/guardians");

    return { revoked: true };
  } catch (error) {
    if (error instanceof Error && error.message.includes("staff membership")) {
      return { error: error.message };
    }
    console.error("[portal] revoke failed", error);
    return { error: "Could not revoke access. Try again." };
  }
}
