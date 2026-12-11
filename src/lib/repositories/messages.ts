import { prisma } from "@/lib/db";
import {
  channelsFromFlags,
  parseTemplateValues,
  templateParamError,
} from "@/lib/messaging";
import type { MessageInput } from "@/lib/validators";

const EDITABLE = ["DRAFT", "REJECTED"];

async function validateAudience(tenantId: string, input: MessageInput) {
  if (input.audience === "CLASS") {
    const schoolClass = await prisma.schoolClass.findFirst({
      where: { id: input.schoolClassId, tenantId },
      select: { id: true },
    });
    if (!schoolClass) throw new Error("Class not found.");
  }
  if (input.audience === "STUDENT") {
    const student = await prisma.student.findFirst({
      where: { id: input.studentId, tenantId },
      select: { id: true },
    });
    if (!student) throw new Error("Student not found.");
  }
}

/**
 * Resolve the chosen template inside the tenant and snapshot it onto the
 * message. A foreign, inactive or parameter-mismatched template is refused.
 */
async function resolveWhatsappTemplate(tenantId: string, input: MessageInput) {
  if (!input.sendWhatsapp || !input.whatsappTemplateId) return null;

  const template = await prisma.whatsAppTemplate.findFirst({
    where: { id: input.whatsappTemplateId, tenantId, isActive: true },
    select: {
      id: true,
      name: true,
      language: true,
      parameterLabels: true,
      contentSid: true,
    },
  });
  if (!template) throw new Error("That WhatsApp template is not available.");

  const labels = parseTemplateValues(template.parameterLabels);
  const params = parseTemplateValues(input.whatsappTemplateParams);
  const error = templateParamError(labels, params);
  if (error) throw new Error(error);

  return {
    id: template.id,
    name: template.name,
    language: template.language,
    contentSid: template.contentSid,
    params: JSON.stringify(params),
  };
}

async function messageData(tenantId: string, input: MessageInput) {
  const template = await resolveWhatsappTemplate(tenantId, input);
  return {
    title: input.title,
    body: input.body,
    audience: input.audience,
    schoolClassId: input.audience === "CLASS" ? (input.schoolClassId ?? null) : null,
    studentId: input.audience === "STUDENT" ? (input.studentId ?? null) : null,
    channels: channelsFromFlags(input),
    whatsappTemplateId: template?.id ?? null,
    whatsappTemplateName: template?.name ?? null,
    whatsappTemplateLanguage: template?.language ?? null,
    whatsappTemplateContentSid: template?.contentSid ?? null,
    whatsappTemplateParams: template?.params ?? null,
  };
}

export async function listMessages(
  tenantId: string,
  status?: "DRAFT" | "PENDING" | "APPROVED" | "REJECTED",
  take = 100,
) {
  return prisma.message.findMany({
    where: { tenantId, ...(status ? { status } : {}) },
    orderBy: { createdAt: "desc" },
    take,
    include: {
      author: { select: { firstName: true, lastName: true } },
      approver: { select: { firstName: true, lastName: true } },
      schoolClass: { select: { name: true } },
      student: { select: { firstName: true, lastName: true, admissionNo: true } },
      _count: { select: { reads: true } },
    },
  });
}

export async function getMessage(tenantId: string, messageId: string) {
  return prisma.message.findFirst({
    where: { id: messageId, tenantId },
    include: {
      author: { select: { id: true, firstName: true, lastName: true } },
      approver: { select: { firstName: true, lastName: true } },
      schoolClass: { select: { id: true, name: true } },
      student: { select: { id: true, firstName: true, lastName: true, admissionNo: true } },
      _count: { select: { reads: true } },
      deliveries: {
        orderBy: [{ channel: "asc" }, { createdAt: "asc" }],
        select: {
          id: true,
          channel: true,
          phone: true,
          status: true,
          provider: true,
          error: true,
          attempts: true,
          sentAt: true,
          deliveredAt: true,
          guardian: { select: { firstName: true, lastName: true } },
        },
      },
      whatsappTemplate: { select: { bodyPreview: true } },
    },
  });
}

export async function createMessage(
  tenantId: string,
  authorId: string,
  input: MessageInput,
) {
  await validateAudience(tenantId, input);
  return prisma.message.create({
    data: {
      tenantId,
      createdByUserId: authorId,
      ...(await messageData(tenantId, input)),
    },
    select: { id: true },
  });
}

export async function updateMessage(
  tenantId: string,
  authorId: string,
  messageId: string,
  input: MessageInput,
) {
  await validateAudience(tenantId, input);
  const result = await prisma.message.updateMany({
    where: {
      id: messageId,
      tenantId,
      createdByUserId: authorId,
      status: { in: EDITABLE },
    },
    data: { ...(await messageData(tenantId, input)), rejectionReason: null },
  });
  if (result.count === 0) {
    throw new Error("This message can no longer be edited.");
  }
  return getMessage(tenantId, messageId);
}

export async function submitMessage(
  tenantId: string,
  authorId: string,
  messageId: string,
) {
  const result = await prisma.message.updateMany({
    where: {
      id: messageId,
      tenantId,
      createdByUserId: authorId,
      status: { in: EDITABLE },
    },
    data: { status: "PENDING", submittedAt: new Date(), rejectionReason: null },
  });
  if (result.count === 0) {
    throw new Error("This message cannot be submitted.");
  }
  return getMessage(tenantId, messageId);
}

/**
 * Maker-checker: approval always requires a different user from the author, and
 * the status transition is guarded so two approvers cannot both succeed.
 */
export async function approveMessage(
  tenantId: string,
  approverId: string,
  messageId: string,
) {
  const message = await prisma.message.findFirst({
    where: { id: messageId, tenantId },
    select: { id: true, status: true, createdByUserId: true },
  });
  if (!message) throw new Error("Message not found.");
  if (message.status !== "PENDING") throw new Error("Only a submitted message can be approved.");
  if (message.createdByUserId === approverId) {
    throw new Error("A second person must approve this message.");
  }

  const result = await prisma.message.updateMany({
    where: {
      id: messageId,
      tenantId,
      status: "PENDING",
      createdByUserId: { not: approverId },
    },
    data: {
      status: "APPROVED",
      approvedByUserId: approverId,
      approvedAt: new Date(),
      rejectionReason: null,
    },
  });
  if (result.count === 0) {
    throw new Error("This message changed while you were approving it. Refresh and retry.");
  }
  return getMessage(tenantId, messageId);
}

export async function rejectMessage(
  tenantId: string,
  approverId: string,
  messageId: string,
  reason: string,
) {
  const message = await prisma.message.findFirst({
    where: { id: messageId, tenantId },
    select: { id: true, status: true, createdByUserId: true },
  });
  if (!message) throw new Error("Message not found.");
  if (message.status !== "PENDING") throw new Error("Only a submitted message can be rejected.");
  if (message.createdByUserId === approverId) {
    throw new Error("A second person must review this message.");
  }

  const result = await prisma.message.updateMany({
    where: {
      id: messageId,
      tenantId,
      status: "PENDING",
      createdByUserId: { not: approverId },
    },
    data: {
      status: "REJECTED",
      approvedByUserId: approverId,
      approvedAt: null,
      rejectionReason: reason,
    },
  });
  if (result.count === 0) {
    throw new Error("This message changed while you were reviewing it. Refresh and retry.");
  }
  return getMessage(tenantId, messageId);
}

export async function listWhatsAppTemplates(
  tenantId: string,
  options: { activeOnly?: boolean } = {},
) {
  return prisma.whatsAppTemplate.findMany({
    where: { tenantId, ...(options.activeOnly ? { isActive: true } : {}) },
    orderBy: [{ isActive: "desc" }, { name: "asc" }],
    include: { _count: { select: { messages: true } } },
  });
}

export async function listWhatsAppTemplateOptions(tenantId: string) {
  const rows = await listWhatsAppTemplates(tenantId, { activeOnly: true });
  return rows.map((template) => ({
    id: template.id,
    name: template.name,
    language: template.language,
    category: template.category,
    bodyPreview: template.bodyPreview,
    contentSid: template.contentSid,
    labels: parseTemplateValues(template.parameterLabels),
  }));
}

export async function createWhatsAppTemplate(
  tenantId: string,
  input: {
    name: string;
    language: string;
    category: string;
    bodyPreview: string;
    parameterLabels: string[];
    contentSid?: string | null;
  },
) {
  const existing = await prisma.whatsAppTemplate.findFirst({
    where: { tenantId, name: input.name, language: input.language },
    select: { id: true },
  });
  if (existing) {
    throw new Error("A template with that name and language already exists.");
  }

  return prisma.whatsAppTemplate.create({
    data: {
      tenantId,
      name: input.name,
      language: input.language,
      category: input.category,
      bodyPreview: input.bodyPreview,
      parameterLabels: JSON.stringify(input.parameterLabels),
      contentSid: input.contentSid?.trim() || null,
    },
    select: { id: true },
  });
}

export async function setWhatsAppTemplateActive(
  tenantId: string,
  templateId: string,
  isActive: boolean,
) {
  const result = await prisma.whatsAppTemplate.updateMany({
    where: { id: templateId, tenantId },
    data: { isActive },
  });
  if (result.count === 0) throw new Error("Template not found.");
}

export async function listMessageAudiences(tenantId: string) {  const [classes, students] = await Promise.all([
    prisma.schoolClass.findMany({
      where: { tenantId },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    prisma.student.findMany({
      where: { tenantId, status: "active" },
      orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
      take: 300,
      select: {
        id: true,
        firstName: true,
        lastName: true,
        admissionNo: true,
        schoolClass: { select: { name: true } },
      },
    }),
  ]);

  return { classes, students };
}
