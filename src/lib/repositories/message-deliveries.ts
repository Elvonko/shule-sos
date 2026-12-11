import { prisma } from "@/lib/db";
import {
  formatChannelBody,
  normalizePhone,
  optOutReason,
  outboundChannels,
  parseTemplateValues,
  sanitizeProviderError,
  sendOutboundMessage,
  type DeliveryStatus,
  type OutboundChannel,
  type WhatsAppTemplateMessage,
} from "@/lib/messaging";

/**
 * Delivery fan-out for approved announcements. The portal copy is the Message
 * row itself; this module handles the optional SMS and WhatsApp copies.
 *
 * Sending is deliberately best effort: one provider failure must never roll back
 * an approval or hide the announcement from the portal. Every recipient/channel
 * pair gets a row so the school can see exactly what happened and retry.
 */

export const MAX_DELIVERY_RECIPIENTS = 500;
const SEND_CONCURRENCY = 5;

export type DeliverySummary = {
  total: number;
  sent: number;
  delivered: number;
  failed: number;
  pending: number;
  skipped: number;
  truncated: boolean;
};

export type DeliveryMessage = {
  id: string;
  title: string;
  body: string;
  audience: string;
  schoolClassId: string | null;
  studentId: string | null;
  channels: string;
  status: string;
  whatsappTemplateName: string | null;
  whatsappTemplateLanguage: string | null;
  whatsappTemplateContentSid: string | null;
  whatsappTemplateParams: string | null;
};

function emptySummary(): DeliverySummary {
  return {
    total: 0,
    sent: 0,
    delivered: 0,
    failed: 0,
    pending: 0,
    skipped: 0,
    truncated: false,
  };
}

export function summarizeStatuses(
  statuses: Array<{ status: string }>,
  truncated = false,
): DeliverySummary {
  const summary = emptySummary();
  summary.total = statuses.length;
  summary.truncated = truncated;
  for (const row of statuses) {
    if (row.status === "SENT") summary.sent += 1;
    else if (row.status === "DELIVERED") summary.delivered += 1;
    else if (row.status === "FAILED") summary.failed += 1;
    else if (row.status === "SKIPPED") summary.skipped += 1;
    else summary.pending += 1;
  }
  return summary;
}

/**
 * Resolve guardians for the message audience. Only active learners count, so a
 * transferred learner does not keep receiving school broadcasts.
 */
export async function resolveMessageRecipients(
  tenantId: string,
  message: DeliveryMessage,
) {
  const studentFilter =
    message.audience === "CLASS" && message.schoolClassId
      ? { tenantId, status: "active", schoolClassId: message.schoolClassId }
      : message.audience === "STUDENT" && message.studentId
        ? { tenantId, status: "active", id: message.studentId }
        : { tenantId, status: "active" };

  const guardians = await prisma.guardian.findMany({
    where: {
      tenantId,
      students: { some: { student: studentFilter } },
    },
    orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
    take: MAX_DELIVERY_RECIPIENTS + 1,
    select: {
      id: true,
      firstName: true,
      lastName: true,
      phone: true,
      smsOptOut: true,
      whatsappOptOut: true,
    },
  });

  return {
    recipients: guardians.slice(0, MAX_DELIVERY_RECIPIENTS),
    truncated: guardians.length > MAX_DELIVERY_RECIPIENTS,
  };
}

async function ensureDeliveries(
  tenantId: string,
  message: DeliveryMessage,
  recipients: Array<{
    id: string;
    phone: string;
    smsOptOut: boolean;
    whatsappOptOut: boolean;
  }>,
  channels: OutboundChannel[],
) {
  const existing = await prisma.messageDelivery.findMany({
    where: { tenantId, messageId: message.id },
    select: { guardianId: true, channel: true },
  });
  const have = new Set(existing.map((row) => `${row.guardianId}:${row.channel}`));

  const rows: Array<{
    tenantId: string;
    messageId: string;
    guardianId: string;
    channel: string;
    phone: string;
    status: string;
    error: string | null;
  }> = [];

  for (const recipient of recipients) {
    const phone = normalizePhone(recipient.phone);
    for (const channel of channels) {
      if (have.has(`${recipient.id}:${channel}`)) continue;
      const optOut = optOutReason(channel, recipient);
      const error = !phone ? "No valid phone number." : optOut;
      rows.push({
        tenantId,
        messageId: message.id,
        guardianId: recipient.id,
        channel,
        phone: phone ?? "",
        status: error ? "SKIPPED" : "PENDING",
        error,
      });
    }
  }

  if (rows.length) {
    await prisma.messageDelivery.createMany({ data: rows });
  }
}

async function sendPending(
  tenantId: string,
  message: DeliveryMessage,
  template: WhatsAppTemplateMessage | undefined,
) {
  const pending = await prisma.messageDelivery.findMany({
    where: { tenantId, messageId: message.id, status: "PENDING" },
    select: {
      id: true,
      channel: true,
      phone: true,
      guardian: { select: { smsOptOut: true, whatsappOptOut: true } },
    },
    orderBy: { createdAt: "asc" },
  });

  for (let index = 0; index < pending.length; index += SEND_CONCURRENCY) {
    const batch = pending.slice(index, index + SEND_CONCURRENCY);
    await Promise.all(
      batch.map(async (delivery) => {
        const channel = delivery.channel as OutboundChannel;
        const optOut = optOutReason(channel, delivery.guardian);
        if (optOut) {
          await prisma.messageDelivery.updateMany({
            where: { id: delivery.id, tenantId, status: "PENDING" },
            data: { status: "SKIPPED", error: optOut },
          });
          return;
        }

        const result = await sendOutboundMessage(channel, {
          to: delivery.phone,
          body: formatChannelBody(channel, message.title, message.body),
          template: channel === "WHATSAPP" ? template : undefined,
        });

        await prisma.messageDelivery.updateMany({
          where: { id: delivery.id, tenantId, status: "PENDING" },
          data: result.ok
            ? {
                status: "SENT",
                provider: result.provider,
                providerMessageId: result.providerMessageId,
                sentAt: new Date(),
                error: null,
                attempts: { increment: 1 },
              }
            : {
                status: "FAILED",
                provider: result.provider,
                error: sanitizeProviderError(result.error),
                attempts: { increment: 1 },
              },
        });
      }),
    );
  }
}

export async function getDeliverySummary(
  tenantId: string,
  messageId: string,
  truncated = false,
): Promise<DeliverySummary> {
  const rows = await prisma.messageDelivery.findMany({
    where: { tenantId, messageId },
    select: { status: true },
  });
  return summarizeStatuses(rows, truncated);
}

/**
 * Create the delivery rows and send every pending copy. Safe to call more than
 * once: existing recipient/channel rows are reused, not duplicated, and a
 * same-process lock stops two overlapping clicks from sending the same copy.
 */
const activeDispatches = new Set<string>();

export async function dispatchMessage(
  tenantId: string,
  messageId: string,
): Promise<DeliverySummary> {
  const key = `${tenantId}:${messageId}`;
  if (activeDispatches.has(key)) {
    return getDeliverySummary(tenantId, messageId);
  }
  activeDispatches.add(key);
  try {
    return await dispatchMessageUnlocked(tenantId, messageId);
  } finally {
    activeDispatches.delete(key);
  }
}

async function dispatchMessageUnlocked(
  tenantId: string,
  messageId: string,
): Promise<DeliverySummary> {
  const message = await prisma.message.findFirst({
    where: { id: messageId, tenantId },
    select: {
      id: true,
      title: true,
      body: true,
      audience: true,
      schoolClassId: true,
      studentId: true,
      channels: true,
      status: true,
      whatsappTemplateName: true,
      whatsappTemplateLanguage: true,
      whatsappTemplateContentSid: true,
      whatsappTemplateParams: true,
    },
  });
  if (!message) throw new Error("Message not found.");
  if (message.status !== "APPROVED") {
    throw new Error("Only an approved message can be sent.");
  }

  const channels = outboundChannels(message.channels);
  if (channels.length === 0) return emptySummary();

  const template: WhatsAppTemplateMessage | undefined =
    message.whatsappTemplateName && message.whatsappTemplateLanguage
      ? {
          name: message.whatsappTemplateName,
          language: message.whatsappTemplateLanguage,
          params: parseTemplateValues(message.whatsappTemplateParams),
          contentSid: message.whatsappTemplateContentSid,
        }
      : undefined;

  const { recipients, truncated } = await resolveMessageRecipients(tenantId, message);
  await ensureDeliveries(tenantId, message, recipients, channels);

  await prisma.message.updateMany({
    where: { id: message.id, tenantId },
    data: { sentAt: new Date() },
  });

  await sendPending(tenantId, message, template);
  return getDeliverySummary(tenantId, message.id, truncated);
}

/** Retry only failures, capped so a permanently bad number cannot loop forever. */
export async function retryFailedDeliveries(
  tenantId: string,
  messageId: string,
): Promise<DeliverySummary> {
  const message = await prisma.message.findFirst({
    where: { id: messageId, tenantId },
    select: { status: true },
  });
  if (!message) throw new Error("Message not found.");
  if (message.status !== "APPROVED") {
    throw new Error("Only an approved message can be sent.");
  }

  // Re-read the guardian's current phone. A skipped copy becomes sendable once
  // the phone is fixed, and a failed copy is updated to the corrected number.
  const stuck = await prisma.messageDelivery.findMany({
    where: {
      tenantId,
      messageId,
      status: { in: ["FAILED", "SKIPPED"] },
      attempts: { lt: 5 },
    },
    select: {
      id: true,
      channel: true,
      status: true,
      guardian: { select: { phone: true, smsOptOut: true, whatsappOptOut: true } },
    },
  });

  for (const row of stuck) {
    const channel = row.channel as OutboundChannel;
    const phone = normalizePhone(row.guardian.phone);
    const optOut = optOutReason(channel, row.guardian);
    if (!phone || optOut) {
      await prisma.messageDelivery.updateMany({
        where: { id: row.id, tenantId, status: row.status, attempts: { lt: 5 } },
        data: {
          status: "SKIPPED",
          phone: phone ?? "",
          error: phone ? optOut : "No valid phone number.",
        },
      });
      continue;
    }
    await prisma.messageDelivery.updateMany({
      where: {
        id: row.id,
        tenantId,
        status: row.status,
        attempts: { lt: 5 },
      },
      data: { status: "PENDING", phone, error: null },
    });
  }

  return dispatchMessage(tenantId, messageId);
}

/**
 * Webhook write path. Tenant and provider are required so a receipt from one
 * provider or school can never move another school's delivery row.
 */
export async function applyDeliveryStatus(input: {
  tenantId: string;
  provider: string;
  providerMessageId: string;
  status: DeliveryStatus;
  error?: string | null;
}): Promise<number> {
  const terminal = input.status === "DELIVERED";
  const notDelivered = input.status !== "DELIVERED";

  const result = await prisma.messageDelivery.updateMany({
    where: {
      tenantId: input.tenantId,
      provider: input.provider,
      providerMessageId: input.providerMessageId,
      ...(notDelivered ? { status: { not: "DELIVERED" } } : {}),
    },
    data: {
      status: input.status,
      ...(terminal ? { deliveredAt: new Date(), error: null } : {}),
      ...(input.status === "FAILED"
        ? {
            error: sanitizeProviderError(
              input.error ?? "The provider reported a delivery failure.",
            ),
          }
        : {}),
      ...(input.status === "SENT" ? { sentAt: new Date() } : {}),
      ...(input.status === "SENT" || input.status === "PENDING" ? { error: null } : {}),
    },
  });

  return result.count;
}
