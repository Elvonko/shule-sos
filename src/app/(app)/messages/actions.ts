"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireSession } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { rateLimit, RATE_LIMITS } from "@/lib/rate-limit";
import { getClientIp, getUserAgent } from "@/lib/request";
import { audit } from "@/lib/audit";
import { messageSchema, messageRejectSchema } from "@/lib/validators";
import {
  approveMessage,
  createMessage,
  rejectMessage,
  submitMessage,
  updateMessage,
} from "@/lib/repositories/messages";
import {
  dispatchMessage,
  retryFailedDeliveries,
} from "@/lib/repositories/message-deliveries";
import type { FormState } from "@/lib/forms";

function invalid(error: z.ZodError): FormState {
  return {
    error: "Please fix the highlighted fields.",
    fieldErrors: z.flattenError(error).fieldErrors as Record<string, string[]>,
  };
}

function throttled(contextUserId: string): boolean {
  return !rateLimit(
    `write:${contextUserId}`,
    RATE_LIMITS.writePerUser.limit,
    RATE_LIMITS.writePerUser.windowMs,
  ).ok;
}

async function auditMessage(input: {
  tenantId: string;
  actorUserId: string;
  action: string;
  messageId: string;
  summary: string;
  metadata?: Record<string, unknown>;
}) {
  await audit({
    ...input,
    entityType: "Message",
    entityId: input.messageId,
    ip: await getClientIp(),
    userAgent: await getUserAgent(),
  });
}

export async function createMessageAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const context = await requireSession();
  if (!can(context.session.role, "messages:write")) {
    return { error: "You do not have permission to write messages." };
  }
  if (throttled(context.session.user.id)) {
    return { error: "Too many changes in a short time. Wait a minute and try again." };
  }

  const parsed = messageSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error);

  let messageId: string;
  try {
    const message = await createMessage(
      context.tenant.id,
      context.session.user.id,
      parsed.data,
    );
    messageId = message.id;
  } catch (error) {
    if (error instanceof Error) {
      if (error.message.includes("not found")) return { error: error.message };
    }
    console.error("[messages] create failed", error);
    return { error: "Could not save the message. Try again." };
  }

  await auditMessage({
    tenantId: context.tenant.id,
    actorUserId: context.session.user.id,
    action: "message.create",
    messageId,
    summary: `Drafted message "${parsed.data.title}" for ${parsed.data.audience.toLowerCase()}`,
  });

  revalidatePath("/messages");
  redirect(`/messages/${messageId}`);
}

export async function updateMessageAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const context = await requireSession();
  if (!can(context.session.role, "messages:write")) {
    return { error: "You do not have permission to edit messages." };
  }
  if (throttled(context.session.user.id)) {
    return { error: "Too many changes in a short time. Wait a minute and try again." };
  }

  const messageId = String(formData.get("messageId") ?? "").trim();
  if (!messageId) return { error: "Message is missing." };

  const parsed = messageSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error);

  try {
    await updateMessage(
      context.tenant.id,
      context.session.user.id,
      messageId,
      parsed.data,
    );
  } catch (error) {
    if (error instanceof Error) {
      if (
        error.message.includes("no longer be edited") ||
        error.message.includes("not found")
      ) {
        return { error: error.message };
      }
    }
    console.error("[messages] update failed", error);
    return { error: "Could not save the message. Try again." };
  }

  await auditMessage({
    tenantId: context.tenant.id,
    actorUserId: context.session.user.id,
    action: "message.update",
    messageId,
    summary: `Updated message "${parsed.data.title}"`,
  });

  revalidatePath("/messages");
  revalidatePath(`/messages/${messageId}`);
  redirect(`/messages/${messageId}?saved=1`);
}

export async function submitMessageAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const context = await requireSession();
  if (!can(context.session.role, "messages:write")) {
    return { error: "You do not have permission to submit messages." };
  }
  if (throttled(context.session.user.id)) {
    return { error: "Too many changes in a short time. Wait a minute and try again." };
  }

  const messageId = String(formData.get("messageId") ?? "").trim();
  if (!messageId) return { error: "Message is missing." };

  try {
    const message = await submitMessage(
      context.tenant.id,
      context.session.user.id,
      messageId,
    );
    if (!message) return { error: "Message not found." };

    await auditMessage({
      tenantId: context.tenant.id,
      actorUserId: context.session.user.id,
      action: "message.submit",
      messageId,
      summary: `Submitted message "${message.title}" for approval`,
    });

    revalidatePath("/messages");
    revalidatePath(`/messages/${messageId}`);
    return { saved: true };
  } catch (error) {
    if (error instanceof Error) {
      if (
        error.message.includes("cannot be submitted") ||
        error.message.includes("not found")
      ) {
        return { error: error.message };
      }
    }
    console.error("[messages] submit failed", error);
    return { error: "Could not submit the message. Try again." };
  }
}

export async function approveMessageAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const context = await requireSession();
  if (!can(context.session.role, "messages:approve")) {
    return { error: "You do not have permission to approve messages." };
  }
  if (throttled(context.session.user.id)) {
    return { error: "Too many changes in a short time. Wait a minute and try again." };
  }

  const messageId = String(formData.get("messageId") ?? "").trim();
  if (!messageId) return { error: "Message is missing." };

  try {
    const message = await approveMessage(
      context.tenant.id,
      context.session.user.id,
      messageId,
    );
    if (!message) return { error: "Message not found." };

    await auditMessage({
      tenantId: context.tenant.id,
      actorUserId: context.session.user.id,
      action: "message.approve",
      messageId,
      summary: `Approved message "${message.title}"`,
      metadata: { authorUserId: message.author.id },
    });

    // The portal copy is live as soon as approval commits. SMS/WhatsApp are best
    // effort: a provider outage must not undo the approval.
    try {
      const delivery = await dispatchMessage(context.tenant.id, messageId);
      if (delivery.total > 0) {
        await auditMessage({
          tenantId: context.tenant.id,
          actorUserId: context.session.user.id,
          action: "message.dispatch",
          messageId,
          summary: `Sent "${message.title}" on ${message.channels} (${delivery.sent + delivery.delivered} sent, ${delivery.failed} failed, ${delivery.skipped} skipped)`,
          metadata: { ...delivery },
        });
      }
    } catch (error) {
      console.error("[messages] dispatch failed", error);
      await auditMessage({
        tenantId: context.tenant.id,
        actorUserId: context.session.user.id,
        action: "message.dispatch_failed",
        messageId,
        summary: `Could not start SMS/WhatsApp delivery for "${message.title}"`,
      });
    }

    revalidatePath("/messages");
    revalidatePath(`/messages/${messageId}`);
    return { saved: true };
  } catch (error) {
    if (error instanceof Error) {
      if (
        error.message.includes("second person") ||
        error.message.includes("can be approved") ||
        error.message.includes("changed while") ||
        error.message.includes("not found")
      ) {
        return { error: error.message };
      }
    }
    console.error("[messages] approve failed", error);
    return { error: "Could not approve the message. Try again." };
  }
}

export async function rejectMessageAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const context = await requireSession();
  if (!can(context.session.role, "messages:approve")) {
    return { error: "You do not have permission to review messages." };
  }
  if (throttled(context.session.user.id)) {
    return { error: "Too many changes in a short time. Wait a minute and try again." };
  }

  const parsed = messageRejectSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error);

  try {
    const message = await rejectMessage(
      context.tenant.id,
      context.session.user.id,
      parsed.data.messageId,
      parsed.data.reason,
    );
    if (!message) return { error: "Message not found." };

    await auditMessage({
      tenantId: context.tenant.id,
      actorUserId: context.session.user.id,
      action: "message.reject",
      messageId: parsed.data.messageId,
      summary: `Returned message "${message.title}" to the author`,
      metadata: { reason: parsed.data.reason },
    });

    revalidatePath("/messages");
    revalidatePath(`/messages/${parsed.data.messageId}`);
    return { saved: true };
  } catch (error) {
    if (error instanceof Error) {
      if (
        error.message.includes("second person") ||
        error.message.includes("can be rejected") ||
        error.message.includes("changed while") ||
        error.message.includes("not found")
      ) {
        return { error: error.message };
      }
    }
    console.error("[messages] reject failed", error);
    return { error: "Could not return the message. Try again." };
  }
}

export async function retryMessageDeliveriesAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const context = await requireSession();
  if (!can(context.session.role, "messages:approve")) {
    return { error: "You do not have permission to retry deliveries." };
  }
  if (
    !rateLimit(`message-retry:${context.session.user.id}`, 5, 60_000).ok
  ) {
    return { error: "Too many retries in a short time. Wait a minute and try again." };
  }

  const messageId = String(formData.get("messageId") ?? "").trim();
  if (!messageId) return { error: "Message is missing." };

  try {
    const delivery = await retryFailedDeliveries(context.tenant.id, messageId);
    if (delivery.total === 0) {
      return { error: "This message has no SMS or WhatsApp copies to send." };
    }

    await auditMessage({
      tenantId: context.tenant.id,
      actorUserId: context.session.user.id,
      action: "message.delivery_retry",
      messageId,
      summary: `Retried failed deliveries (${delivery.sent + delivery.delivered} sent, ${delivery.failed} failed)`,
      metadata: { ...delivery },
    });

    revalidatePath(`/messages/${messageId}`);
    return { saved: true };
  } catch (error) {
    if (error instanceof Error && error.message.includes("not found")) {
      return { error: error.message };
    }
    console.error("[messages] delivery retry failed", error);
    return { error: "Could not retry the deliveries. Try again." };
  }
}
