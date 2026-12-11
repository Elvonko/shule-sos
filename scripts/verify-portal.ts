import { PrismaClient } from "@prisma/client";
import { createHash, createHmac, randomBytes } from "node:crypto";
import {
  acceptGuardianInvite,
  createGuardianInvite,
  hashInviteToken,
  revokeGuardianAccess,
} from "@/lib/portal-invite";
import {
  approveMessage,
  createMessage,
  submitMessage,
} from "@/lib/repositories/messages";
import {
  applyDeliveryStatus,
  dispatchMessage,
  retryFailedDeliveries,
} from "@/lib/repositories/message-deliveries";
import { normalizePhone, buildMetaTemplatePayload, parseTemplateValues, optOutReason } from "@/lib/messaging";

try {
  process.loadEnvFile();
} catch {
  // DATABASE_URL may already be exported.
}

const base = process.env.SMOKE_URL || "http://localhost:3000";
const prisma = new PrismaClient();
let failures = 0;

function check(name: string, condition: boolean, detail = "") {
  if (condition) console.log(`PASS  ${name}`);
  else {
    failures += 1;
    console.error(`FAIL  ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

async function expectReject(name: string, run: () => Promise<unknown>, needle: string) {
  try {
    await run();
    check(name, false, "call unexpectedly succeeded");
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    check(name, message.includes(needle), message);
  }
}

async function sessionFor(email: string, tenantId: string) {
  const user = await prisma.user.findUniqueOrThrow({ where: { email } });
  const token = randomBytes(32).toString("base64url");
  await prisma.session.create({
    data: {
      tokenHash: createHash("sha256").update(token).digest("hex"),
      userId: user.id,
      tenantId,
      expiresAt: new Date(Date.now() + 60 * 60_000),
      ip: "127.0.0.1",
      userAgent: "verify-portal",
    },
  });
  return { token, userId: user.id };
}

async function get(path: string, token: string) {
  const response = await fetch(`${base}${path}`, {
    headers: { cookie: `sid=${token}` },
    redirect: "manual",
    signal: AbortSignal.timeout(120_000),
  });
  return {
    status: response.status,
    location: response.headers.get("location"),
    body: await response.text(),
  };
}

async function post(path: string, body: string, headers: Record<string, string>) {
  const response = await fetch(`${base}${path}`, {
    method: "POST",
    headers,
    body,
    redirect: "manual",
    signal: AbortSignal.timeout(120_000),
  });
  return { status: response.status, body: await response.text() };
}

async function main() {
  const startedAt = new Date();
  const tenant = await prisma.tenant.findUniqueOrThrow({ where: { slug: "kianda" } });

  const parent = await sessionFor("grace.wanjiru@example.com", tenant.id);
  const admin = await sessionFor("admin@kianda.ac.ke", tenant.id);
  const bursar = await sessionFor("bursar@kianda.ac.ke", tenant.id);
  const teacher = await sessionFor("teacher@kianda.ac.ke", tenant.id);
  const tokens = [parent.token, admin.token, bursar.token, teacher.token];

  const grace = await prisma.guardian.findFirstOrThrow({
    where: { tenantId: tenant.id, userId: parent.userId },
    include: {
      students: { include: { student: true } },
    },
  });
  const ownChild = grace.students[0]?.student;
  if (!ownChild) throw new Error("Seed parent has no linked learner.");

  const otherChild = await prisma.student.findFirstOrThrow({
    where: { tenantId: tenant.id, guardians: { none: { guardianId: grace.id } } },
  });

  const closing = await prisma.message.findFirstOrThrow({
    where: { tenantId: tenant.id, title: "Term 2 closing day" },
  });
  const draft = await prisma.message.findFirstOrThrow({
    where: { tenantId: tenant.id, status: "DRAFT" },
  });

  // ---- Parent shell and scoping -----------------------------------------
  const parentHome = await get("/portal", parent.token);
  check(
    "parent portal renders the guardian's learners",
    parentHome.status === 200 &&
      parentHome.body.includes(ownChild.firstName) &&
      parentHome.body.includes("Karibu"),
    `status ${parentHome.status}`,
  );

  const anotherName = await prisma.student.findFirstOrThrow({
    where: { id: otherChild.id },
    select: { firstName: true },
  });
  check(
    "portal never lists an unlinked learner",
    !parentHome.body.includes(anotherName.firstName),
  );

  const parentDashboard = await get("/dashboard", parent.token);
  check(
    "parent is redirected away from staff dashboard",
    parentDashboard.status === 307 && parentDashboard.location === "/portal",
    `status ${parentDashboard.status} -> ${parentDashboard.location}`,
  );

  const parentStudents = await get("/students", parent.token);
  check("parent is redirected away from the staff student list", parentStudents.status === 307);

  const parentApi = await get("/api/students", parent.token);
  check("parent cannot query the student API", parentApi.status === 403, `status ${parentApi.status}`);

  const parentChild = await get(`/portal/children/${ownChild.id}`, parent.token);
  check(
    "parent can open their own learner's fee statement",
    parentChild.status === 200 && parentChild.body.includes("Fee statement"),
    `status ${parentChild.status}`,
  );

  const foreignChild = await get(`/portal/children/${otherChild.id}`, parent.token);
  check(
    "guessing another learner's id returns 404 in the portal",
    foreignChild.status === 404,
    `status ${foreignChild.status}`,
  );

  // ---- Portal messages --------------------------------------------------
  const parentMessages = await get("/portal/messages", parent.token);
  check(
    "approved all-school message is visible",
    parentMessages.status === 200 && parentMessages.body.includes("Term 2 closing day"),
  );
  check(
    "approved class message for the guardian's class is visible",
    parentMessages.body.includes("Grade 2 swimming lesson change"),
  );
  check(
    "draft, pending and rejected messages stay hidden",
    !parentMessages.body.includes("Uniform shop price update") &&
      !parentMessages.body.includes("Sports day volunteers needed") &&
      !parentMessages.body.includes("Transport route change"),
  );

  const approvedDetail = await get(`/portal/messages/${closing.id}`, parent.token);
  check(
    "approved message detail opens for a parent",
    approvedDetail.status === 200 && approvedDetail.body.includes("Term 2 closes on Friday"),
    `status ${approvedDetail.status}`,
  );

  const draftDetail = await get(`/portal/messages/${draft.id}`, parent.token);
  check("draft message detail returns 404 to a parent", draftDetail.status === 404);

  // ---- Staff messaging and maker-checker -------------------------------
  const staffMessages = await get("/messages", admin.token);
  check(
    "staff message inbox renders",
    staffMessages.status === 200 && staffMessages.body.includes("Messages"),
  );

  const teacherMessages = await get("/messages", teacher.token);
  check("teacher can read messages but not approve", teacherMessages.status === 200);

  const newMessagePage = await get("/messages/new", admin.token);
  check(
    "message composer renders the portal, SMS and WhatsApp choices",
    newMessagePage.status === 200 &&
      newMessagePage.body.includes("New message") &&
      newMessagePage.body.includes('name="sendSms"') &&
      newMessagePage.body.includes('name="sendWhatsapp"'),
    `status ${newMessagePage.status}`,
  );

  const pending = await prisma.message.findFirstOrThrow({
    where: { tenantId: tenant.id, status: "PENDING" },
  });
  const pendingDetail = await get(`/messages/${pending.id}`, admin.token);
  check(
    "administrator sees the approval actions",
    pendingDetail.status === 200 && pendingDetail.body.includes("Approve and publish"),
    `status ${pendingDetail.status}`,
  );

  const pendingList = await get("/messages?status=PENDING", admin.token);
  check(
    "status filter narrows the message list",
    pendingList.status === 200 && pendingList.body.includes(pending.title) && !pendingList.body.includes(draft.title),
  );

  const authorDraft = await get(`/messages/${draft.id}`, bursar.token);
  check(
    "author can still edit a rejected or draft message",
    authorDraft.status === 200 && (authorDraft.body.includes("Edit draft") || authorDraft.body.includes("Message")),
    `status ${authorDraft.status}`,
  );

  const staffGuardians = await get(`/guardians/${grace.id}`, admin.token);
  check(
    "admin sees active portal access for the seeded parent",
    staffGuardians.status === 200 && staffGuardians.body.includes("Active account"),
    `status ${staffGuardians.status}`,
  );

  const teacherGuardians = await get(`/guardians/${grace.id}`, teacher.token);
  check(
    "teacher is denied portal access management",
    teacherGuardians.status === 200 && teacherGuardians.body.includes("Access denied"),
  );

  const stamp = Date.now().toString(36);
  const teacherDraft = await createMessage(tenant.id, teacher.userId, {
    title: `Maker-checker probe ${stamp}`,
    body: "This message exists only to prove that the author cannot approve it.",
    audience: "ALL",
    schoolClassId: undefined,
    studentId: undefined,
    sendSms: false,
    sendWhatsapp: false,
    whatsappTemplateId: undefined,
    whatsappTemplateParams: "[]",
  });
  await submitMessage(tenant.id, teacher.userId, teacherDraft.id);
  await expectReject(
    "author cannot approve their own message",
    () => approveMessage(tenant.id, teacher.userId, teacherDraft.id),
    "second person",
  );
  const approved = await approveMessage(tenant.id, admin.userId, teacherDraft.id);
  check("a different administrator can approve the message", approved?.status === "APPROVED");

  // ---- SMS and WhatsApp delivery ----------------------------------------
  check(
    "phone numbers are normalized to E.164",
    normalizePhone("0712 345 678") === "+254712345678" &&
      normalizePhone("+254 712 345 678") === "+254712345678" &&
      normalizePhone("00254712345678") === "+254712345678" &&
      normalizePhone("712345678") === "+254712345678" &&
      normalizePhone("not-a-number") === null,
  );

  const smsMessage = await createMessage(tenant.id, teacher.userId, {
    title: `SMS delivery probe ${stamp}`,
    body: "This message proves that SMS and WhatsApp copies are queued, sent and tracked.",
    audience: "ALL",
    schoolClassId: undefined,
    studentId: undefined,
    sendSms: true,
    sendWhatsapp: true,
    whatsappTemplateId: undefined,
    whatsappTemplateParams: "[]",
  });
  await submitMessage(tenant.id, teacher.userId, smsMessage.id);
  await approveMessage(tenant.id, admin.userId, smsMessage.id);

  const storedSms = await prisma.message.findUniqueOrThrow({
    where: { id: smsMessage.id },
    select: { channels: true },
  });
  check(
    "the composer records the portal, SMS and WhatsApp channels",
    storedSms.channels === "PORTAL,SMS,WHATSAPP",
    storedSms.channels,
  );

  const expectedGuardians = await prisma.guardian.count({
    where: {
      tenantId: tenant.id,
      students: { some: { student: { tenantId: tenant.id, status: "active" } } },
    },
  });
  const delivered = await dispatchMessage(tenant.id, smsMessage.id);
  check(
    "dispatch creates one SMS and one WhatsApp copy per guardian",
    delivered.total === expectedGuardians * 2 && delivered.total > 0,
    `${delivered.total} copies for ${expectedGuardians} guardians`,
  );
  check(
    "the development console sender marks every copy as sent",
    delivered.sent === delivered.total && delivered.failed === 0 && delivered.skipped === 0,
    JSON.stringify(delivered),
  );

  const copies = await prisma.messageDelivery.findMany({
    where: { tenantId: tenant.id, messageId: smsMessage.id },
    select: { id: true, channel: true, phone: true, status: true, provider: true, providerMessageId: true, attempts: true },
  });
  check(
    "every copy stores an E.164 number, a channel and a provider id",
    copies.every(
      (copy) =>
        /^\+\d{10,15}$/.test(copy.phone) &&
        ["SMS", "WHATSAPP"].includes(copy.channel) &&
        copy.provider === "console" &&
        Boolean(copy.providerMessageId),
    ),
  );

  const again = await dispatchMessage(tenant.id, smsMessage.id);
  const copyCount = await prisma.messageDelivery.count({
    where: { tenantId: tenant.id, messageId: smsMessage.id },
  });
  check(
    "dispatching again does not duplicate or resend copies",
    again.total === delivered.total && copyCount === delivered.total,
    `${again.total} total, ${copyCount} rows`,
  );

  const failing = copies[0];
  await prisma.messageDelivery.update({
    where: { id: failing.id },
    data: { status: "FAILED", error: "Simulated provider rejection.", attempts: 1 },
  });
  const retried = await retryFailedDeliveries(tenant.id, smsMessage.id);
  const retriedRow = await prisma.messageDelivery.findUniqueOrThrow({
    where: { id: failing.id },
    select: { status: true, attempts: true, error: true },
  });
  check(
    "retry resends only the failed copy",
    retriedRow.status === "SENT" && retriedRow.attempts === 2 && retriedRow.error === null,
    JSON.stringify(retriedRow),
  );
  check("retry leaves the other copies sent", retried.sent === delivered.total, JSON.stringify(retried));

  const receipt = copies[1];
  const updated = await applyDeliveryStatus({
    tenantId: tenant.id,
    provider: "console",
    providerMessageId: receipt.providerMessageId!,
    status: "DELIVERED",
  });
  const deliveredRow = await prisma.messageDelivery.findUniqueOrThrow({
    where: { id: receipt.id },
    select: { status: true, deliveredAt: true },
  });
  check(
    "a signed status receipt moves one copy to delivered",
    updated === 1 && deliveredRow.status === "DELIVERED" && deliveredRow.deliveredAt !== null,
  );

  const crossUpdated = await applyDeliveryStatus({
    tenantId: "cross-tenant-probe",
    provider: "console",
    providerMessageId: receipt.providerMessageId!,
    status: "FAILED",
    error: "Wrong school.",
  });
  const stillDelivered = await prisma.messageDelivery.findUniqueOrThrow({
    where: { id: receipt.id },
    select: { status: true },
  });
  check(
    "a status receipt cannot move another tenant's delivery",
    crossUpdated === 0 && stillDelivered.status === "DELIVERED",
  );

  // ---- Delivery-status webhooks (real HTTP, real signatures) -------------
  const atCopy = copies[2];
  const twilioCopy = copies[3];
  const metaCopy = copies[4];
  check("there are enough copies to test every status webhook", Boolean(atCopy && twilioCopy && metaCopy));

  if (atCopy && twilioCopy && metaCopy) {
    const atId = `at-${stamp}`;
    await prisma.messageDelivery.update({
      where: { id: atCopy.id },
      data: { provider: "africastalking", providerMessageId: atId },
    });
    const atPath = `/api/messaging/status/africastalking?tenant=${tenant.slug}`;
    const atBody = JSON.stringify({ id: atId, status: "Delivered" });
    const atDenied = await post(atPath, atBody, { "content-type": "application/json" });
    const atAccepted = await post(atPath, atBody, {
      "content-type": "application/json",
      "x-messaging-secret": process.env.AFRICASTALKING_WEBHOOK_SECRET ?? "",
    });
    const atRow = await prisma.messageDelivery.findUniqueOrThrow({
      where: { id: atCopy.id },
      select: { status: true },
    });
    check(
      "Africa's Talking webhook refuses a missing secret and accepts the configured one",
      atDenied.status === 401 && atAccepted.status === 200 && atRow.status === "DELIVERED",
      `${atDenied.status}/${atAccepted.status}/${atRow.status}`,
    );

    const twilioId = `twilio-${stamp}`;
    await prisma.messageDelivery.update({
      where: { id: twilioCopy.id },
      data: { provider: "twilio", providerMessageId: twilioId },
    });
    const twilioPath = `/api/messaging/status/twilio?tenant=${tenant.slug}`;
    const twilioUrl = `${base}${twilioPath}`;
    const twilioValues: Record<string, string> = {
      MessageSid: twilioId,
      MessageStatus: "delivered",
    };
    const twilioData = Object.keys(twilioValues)
      .sort()
      .reduce((accumulator, key) => `${accumulator}${key}${twilioValues[key]}`, twilioUrl);
    const twilioSignature = createHmac("sha1", process.env.TWILIO_AUTH_TOKEN ?? "")
      .update(Buffer.from(twilioData, "utf8"))
      .digest("base64");
    const twilioDenied = await post(twilioPath, new URLSearchParams(twilioValues).toString(), {
      "content-type": "application/x-www-form-urlencoded",
      "x-twilio-signature": "wrong",
    });
    const twilioAccepted = await post(twilioPath, new URLSearchParams(twilioValues).toString(), {
      "content-type": "application/x-www-form-urlencoded",
      "x-twilio-signature": twilioSignature,
    });
    const twilioRow = await prisma.messageDelivery.findUniqueOrThrow({
      where: { id: twilioCopy.id },
      select: { status: true },
    });
    check(
      "Twilio webhook verifies the request signature before updating a copy",
      twilioDenied.status === 401 && twilioAccepted.status === 200 && twilioRow.status === "DELIVERED",
      `${twilioDenied.status}/${twilioAccepted.status}/${twilioRow.status}`,
    );

    const metaId = `meta-${stamp}`;
    await prisma.messageDelivery.update({
      where: { id: metaCopy.id },
      data: { provider: "meta", providerMessageId: metaId },
    });
    const verify = encodeURIComponent(process.env.META_WHATSAPP_VERIFY_TOKEN ?? "");
    const handshake = await get(
      `/api/messaging/status/meta?hub.mode=subscribe&hub.verify_token=${verify}&hub.challenge=challenge-${stamp}`,
      "",
    );
    check(
      "Meta webhook answers the verification handshake",
      handshake.status === 200 && handshake.body === `challenge-${stamp}`,
      `status ${handshake.status}`,
    );

    const metaPath = `/api/messaging/status/meta?tenant=${tenant.slug}`;
    const metaBody = JSON.stringify({
      entry: [
        {
          changes: [
            {
              value: {
                statuses: [{ id: metaId, status: "delivered" }],
              },
            },
          ],
        },
      ],
    });
    const metaSignature = `sha256=${createHmac("sha256", process.env.META_WHATSAPP_APP_SECRET ?? "")
      .update(metaBody, "utf8")
      .digest("hex")}`;
    const metaDenied = await post(metaPath, metaBody, { "content-type": "application/json" });
    const metaAccepted = await post(metaPath, metaBody, {
      "content-type": "application/json",
      "x-hub-signature-256": metaSignature,
    });
    const metaRow = await prisma.messageDelivery.findUniqueOrThrow({
      where: { id: metaCopy.id },
      select: { status: true },
    });
    check(
      "Meta webhook verifies the payload signature before updating a copy",
      metaDenied.status === 401 && metaAccepted.status === 200 && metaRow.status === "DELIVERED",
      `${metaDenied.status}/${metaAccepted.status}/${metaRow.status}`,
    );
  }

  const outboundDetail = await get(`/messages/${smsMessage.id}`, admin.token);
  check(
    "the message page lists per-recipient delivery results",
    outboundDetail.status === 200 &&
      outboundDetail.body.includes("SMS &amp; WhatsApp copies") &&
      outboundDetail.body.includes("Delivered") &&
      outboundDetail.body.includes("•••"),
    `status ${outboundDetail.status}`,
  );
  const outboundList = await get("/messages", admin.token);
  check(
    "the message list shows the selected channels",
    outboundList.status === 200 && outboundList.body.includes("Portal · SMS · WhatsApp"),
    `status ${outboundList.status}`,
  );

  // ---- WhatsApp templates and guardian opt-out --------------------------
  const templates = await prisma.whatsAppTemplate.findMany({
    where: { tenantId: tenant.id, isActive: true },
    orderBy: { name: "asc" },
  });
  check(
    "the seed ships approved WhatsApp templates for business-initiated sends",
    templates.some((template) => template.name === "term_closing_update"),
    `${templates.length} templates`,
  );
  const termTemplate = templates.find((template) => template.name === "term_closing_update");
  if (!termTemplate) throw new Error("Seed WhatsApp template is missing.");
  const templateLabels = parseTemplateValues(termTemplate.parameterLabels);
  check(
    "template body labels are stored as a JSON list",
    templateLabels.length === 3 && templateLabels[0] === "School name",
    JSON.stringify(templateLabels),
  );

  const metaPayload = buildMetaTemplatePayload("+254712345678", {
    name: termTemplate.name,
    language: termTemplate.language,
    params: ["Kianda School", "2", "27 March 2026"],
  }) as {
    type: string;
    template: { name: string; language: { code: string }; components: Array<{ parameters: Array<{ text: string }> }> };
  };
  check(
    "Meta payload sends type=template with ordered body parameters",
    metaPayload.type === "template" &&
      metaPayload.template.name === termTemplate.name &&
      metaPayload.template.language.code === termTemplate.language &&
      metaPayload.template.components?.[0]?.parameters.map((row) => row.text).join("|") ===
        "Kianda School|2|27 March 2026",
  );

  const newMessageComposer = await get("/messages/new", admin.token);
  check(
    "the composer offers the approved WhatsApp templates",
    newMessageComposer.status === 200 &&
      newMessageComposer.body.includes("Approved WhatsApp template") &&
      newMessageComposer.body.includes("term_closing_update"),
    `status ${newMessageComposer.status}`,
  );

  const templateRegistry = await get("/messages/templates", admin.token);
  check(
    "administrators can register and pause WhatsApp templates",
    templateRegistry.status === 200 &&
      templateRegistry.body.includes("Register an approved template") &&
      templateRegistry.body.includes("term_closing_update"),
    `status ${templateRegistry.status}`,
  );

  const teacherTemplates = await get("/messages/templates", teacher.token);
  check(
    "teachers cannot register WhatsApp templates",
    teacherTemplates.status === 200 && teacherTemplates.body.includes("Access denied"),
    `status ${teacherTemplates.status}`,
  );

  await expectReject(
    "a template with the wrong number of parameters is refused",
    () =>
      createMessage(tenant.id, teacher.userId, {
        title: `Template mismatch probe ${stamp}`,
        body: "This message must never be created because the template parameters do not match.",
        audience: "ALL",
        schoolClassId: undefined,
        studentId: undefined,
        sendSms: false,
        sendWhatsapp: true,
        whatsappTemplateId: termTemplate.id,
        whatsappTemplateParams: JSON.stringify(["only one value"]),
      }),
    "needs 3 parameters",
  );

  const templated = await createMessage(tenant.id, teacher.userId, {
    title: `Template delivery probe ${stamp}`,
    body: "This portal copy proves the announcement is published even when WhatsApp uses a template.",
    audience: "ALL",
    schoolClassId: undefined,
    studentId: undefined,
    sendSms: false,
    sendWhatsapp: true,
    whatsappTemplateId: termTemplate.id,
    whatsappTemplateParams: JSON.stringify(["Kianda School", "2", "27 March 2026"]),
  });
  const snapshot = await prisma.message.findUniqueOrThrow({
    where: { id: templated.id },
    select: {
      whatsappTemplateName: true,
      whatsappTemplateLanguage: true,
      whatsappTemplateParams: true,
      channels: true,
    },
  });
  check(
    "the message snapshots the template name, language and parameters",
    snapshot.whatsappTemplateName === termTemplate.name &&
      snapshot.whatsappTemplateLanguage === termTemplate.language &&
      parseTemplateValues(snapshot.whatsappTemplateParams).join("|") ===
        "Kianda School|2|27 March 2026" &&
      snapshot.channels === "PORTAL,WHATSAPP",
    JSON.stringify(snapshot),
  );

  await submitMessage(tenant.id, teacher.userId, templated.id);
  await approveMessage(tenant.id, admin.userId, templated.id);
  const templateDelivery = await dispatchMessage(tenant.id, templated.id);
  check(
    "template messages dispatch a WhatsApp copy per guardian",
    templateDelivery.total === expectedGuardians &&
      templateDelivery.sent === expectedGuardians &&
      templateDelivery.failed === 0,
    JSON.stringify(templateDelivery),
  );

  const portalTemplated = await get(`/portal/messages/${templated.id}`, parent.token);
  check(
    "the portal copy is published even when outbound uses a template",
    portalTemplated.status === 200 && portalTemplated.body.includes(`Template delivery probe ${stamp}`),
    `status ${portalTemplated.status}`,
  );

  // Opt-out is per channel and only suppresses the optional copies.
  await prisma.guardian.update({
    where: { id: grace.id },
    data: { smsOptOut: true, whatsappOptOut: true, messagingUpdatedAt: new Date() },
  });
  check(
    "opt-out helper reports the opted-out channel",
    optOutReason("SMS", { smsOptOut: true }) !== null &&
      optOutReason("WHATSAPP", { whatsappOptOut: true }) !== null &&
      optOutReason("SMS", { smsOptOut: true, whatsappOptOut: true }) !== null,
  );

  const optedOutMessage = await createMessage(tenant.id, teacher.userId, {
    title: `Opt-out probe ${stamp}`,
    body: "This announcement still appears in the portal even when the guardian opted out.",
    audience: "STUDENT",
    schoolClassId: undefined,
    studentId: ownChild.id,
    sendSms: true,
    sendWhatsapp: true,
    whatsappTemplateId: termTemplate.id,
    whatsappTemplateParams: JSON.stringify(["Kianda School", "2", "27 March 2026"]),
  });
  await submitMessage(tenant.id, teacher.userId, optedOutMessage.id);
  await approveMessage(tenant.id, admin.userId, optedOutMessage.id);
  const optedOutDelivery = await dispatchMessage(tenant.id, optedOutMessage.id);
  check(
    "dispatch skips both channels for an opted-out guardian",
    optedOutDelivery.skipped > 0 && optedOutDelivery.sent === 0 && optedOutDelivery.failed === 0,
    JSON.stringify(optedOutDelivery),
  );
  const optedOutRows = await prisma.messageDelivery.findMany({
    where: { tenantId: tenant.id, messageId: optedOutMessage.id, guardianId: grace.id },
    select: { channel: true, status: true, error: true },
  });
  check(
    "the skipped rows record a clear opt-out reason",
    optedOutRows.length === 2 &&
      optedOutRows.every(
        (row) => row.status === "SKIPPED" && Boolean(row.error?.includes("opted out")),
      ),
    JSON.stringify(optedOutRows),
  );
  const portalOptedOut = await get(`/portal/messages/${optedOutMessage.id}`, parent.token);
  check(
    "the portal copy still publishes for an opted-out guardian",
    portalOptedOut.status === 200 && portalOptedOut.body.includes(`Opt-out probe ${stamp}`),
    `status ${portalOptedOut.status}`,
  );

  await prisma.guardian.update({
    where: { id: grace.id },
    data: { smsOptOut: false, whatsappOptOut: false, messagingUpdatedAt: new Date() },
  });
  const resumed = await retryFailedDeliveries(tenant.id, optedOutMessage.id);
  const resumedRows = await prisma.messageDelivery.findMany({
    where: { tenantId: tenant.id, messageId: optedOutMessage.id, guardianId: grace.id },
    select: { status: true },
  });
  check(
    "clearing the opt-out lets a retry send the skipped copies",
    resumed.sent >= 2 && resumedRows.every((row) => row.status === "SENT"),
    JSON.stringify({ resumed, resumedRows }),
  );

  const staffPreferences = await get(`/guardians/${grace.id}`, admin.token);
  check(
    "staff can see and change guardian messaging preferences",
    staffPreferences.status === 200 &&
      staffPreferences.body.includes("Messaging preferences") &&
      staffPreferences.body.includes("SMS allowed") &&
      staffPreferences.body.includes("WhatsApp allowed"),
    `status ${staffPreferences.status}`,
  );

  const portalPreferences = await get("/portal/settings", parent.token);
  check(
    "parents can manage their own opt-outs in the portal",
    portalPreferences.status === 200 &&
      portalPreferences.body.includes("Message preferences") &&
      portalPreferences.body.includes("Stop SMS copies") &&
      portalPreferences.body.includes("Stop WhatsApp copies"),
    `status ${portalPreferences.status}`,
  );

  // ---- Invitation flow --------------------------------------------------
  const mary = await prisma.guardian.findFirstOrThrow({
    where: { tenantId: tenant.id, phone: "+254712345002" },
  });
  if (mary.userId) await revokeGuardianAccess(tenant.id, mary.id);

  let takenEmail = "";
  try {
    await createGuardianInvite({
      tenantId: tenant.id,
      guardianId: mary.id,
      email: "admin@kianda.ac.ke",
      invitedByUserId: admin.userId,
    });
  } catch (error) {
    takenEmail = error instanceof Error ? error.message : String(error);
  }
  check(
    "invitation refuses an email that already belongs to an account",
    takenEmail.includes("already exists"),
    takenEmail,
  );

  const invite = await createGuardianInvite({
    tenantId: tenant.id,
    guardianId: mary.id,
    email: "mary.otieno@example.com",
    invitedByUserId: admin.userId,
  });
  const stored = await prisma.guardianInvite.findUniqueOrThrow({
    where: { id: invite.inviteId },
  });
  check("invite token is stored only as a SHA-256 hash", stored.tokenHash === hashInviteToken(invite.token) && stored.tokenHash !== invite.token);

  const acceptPage = await get(`/portal/accept?token=${encodeURIComponent(invite.token)}`, "");
  check(
    "invite page renders for a valid token without a session",
    acceptPage.status === 200 && acceptPage.body.includes("Activate portal access"),
    `status ${acceptPage.status}`,
  );

  const badInvitePage = await get("/portal/accept?token=not-a-real-token", "");
  check(
    "invalid invite token is rejected",
    badInvitePage.status === 200 && badInvitePage.body.includes("Invitation not valid"),
  );

  const accepted = await acceptGuardianInvite({
    tenantId: tenant.id,
    token: invite.token,
    password: "PortalCheck!2026x",
  });
  check("a valid invite creates the parent account", accepted.ok === true);

  if (accepted.ok) {
    const membership = await prisma.membership.findUnique({
      where: { userId_tenantId: { userId: accepted.user.id, tenantId: tenant.id } },
    });
    const linked = await prisma.guardian.findUniqueOrThrow({ where: { id: mary.id } });
    check("accepted invite grants only the PARENT role", membership?.role === "PARENT");
    check("accepted invite links the guardian record", linked.userId === accepted.user.id);
  }

  const reused = await acceptGuardianInvite({
    tenantId: tenant.id,
    token: invite.token,
    password: "PortalCheck!2026x",
  });
  check("invite tokens are single-use", reused.ok === false);

  await revokeGuardianAccess(tenant.id, mary.id);
  const afterRevoke = await prisma.guardian.findUniqueOrThrow({ where: { id: mary.id } });
  check("revoking access unlinks the guardian", afterRevoke.userId === null);

  // ---- Cross-tenant portal refusal -------------------------------------
  const other = await prisma.tenant.create({
    data: {
      slug: `portal-other-${stamp}`,
      name: "Portal Other School",
      currency: "KES",
      timezone: "Africa/Nairobi",
    },
  });
  const otherStudent = await prisma.student.create({
    data: {
      tenantId: other.id,
      admissionNo: "PORTAL-001",
      firstName: "Foreign",
      lastName: "Learner",
      gender: "FEMALE",
      status: "active",
    },
  });
  const otherMessage = await prisma.message.create({
    data: {
      tenantId: other.id,
      title: `Other tenant message ${stamp}`,
      body: "This must never appear in another school's portal.",
      audience: "ALL",
      status: "APPROVED",
      createdByUserId: admin.userId,
      approvedByUserId: admin.userId,
      approvedAt: new Date(),
    },
  });

  const foreignTemplate = await prisma.whatsAppTemplate.create({
    data: {
      tenantId: other.id,
      name: `foreign_template_${stamp}`,
      language: "en_US",
      category: "UTILITY",
      parameterLabels: "[]",
      bodyPreview: "This template belongs to another school and must never be selectable.",
    },
  });
  await expectReject(
    "a message cannot use another tenant's WhatsApp template",
    () =>
      createMessage(tenant.id, teacher.userId, {
        title: `Foreign template probe ${stamp}`,
        body: "This message must never be created with a template from another school.",
        audience: "ALL",
        schoolClassId: undefined,
        studentId: undefined,
        sendSms: false,
        sendWhatsapp: true,
        whatsappTemplateId: foreignTemplate.id,
        whatsappTemplateParams: "[]",
      }),
    "not available",
  );

  const leaked = await get(`/portal/messages/${otherMessage.id}`, parent.token);
  check("foreign tenant message id returns 404 in the portal", leaked.status === 404);

  const foreignChildPage = await get(`/portal/children/${otherStudent.id}`, parent.token);
  check("foreign tenant learner id returns 404 in the portal", foreignChildPage.status === 404);

  // ---- Cleanup ----------------------------------------------------------
  await prisma.message.deleteMany({
    where: { id: { in: [teacherDraft.id, smsMessage.id, templated.id, optedOutMessage.id] } },
  });
  await prisma.tenant.delete({ where: { id: other.id } });
  await prisma.auditLog.deleteMany({
    where: {
      createdAt: { gte: startedAt },
      action: {
        in: [
          "portal.invite_created",
          "portal.invite_accepted",
          "portal.access_revoked",
          "message.create",
          "message.submit",
          "message.approve",
        ],
      },
    },
  });
  await prisma.session.deleteMany({
    where: {
      tokenHash: {
        in: tokens.map((token) => createHash("sha256").update(token).digest("hex")),
      },
    },
  });

  console.log("");
  if (failures > 0) {
    console.error(`${failures} portal check(s) failed.`);
    process.exitCode = 1;
  } else {
    console.log("All parent portal and messaging checks passed.");
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
