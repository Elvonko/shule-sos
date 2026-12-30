import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { PrismaClient } from "@prisma/client";

try {
  process.loadEnvFile();
} catch {
  // DATABASE_URL may already be exported.
}

const root = resolve(process.cwd());
const failures: string[] = [];

function pass(name: string) {
  console.log(`PASS  ${name}`);
}

function fail(name: string, detail: string) {
  failures.push(name);
  console.error(`FAIL  ${name} — ${detail}`);
}

function expect(condition: boolean, name: string, detail = "check did not hold") {
  if (condition) pass(name);
  else fail(name, detail);
}

function read(relativePath: string): string {
  return readFileSync(join(root, relativePath), "utf8");
}

function walk(directory: string, files: string[] = []): string[] {
  for (const entry of readdirSync(directory)) {
    const full = join(directory, entry);
    const info = statSync(full);
    if (info.isDirectory()) walk(full, files);
    else if (/\.(ts|tsx|js|mjs)$/.test(entry)) files.push(full);
  }
  return files;
}

const middleware = read("src/middleware.ts");
const session = read("src/lib/session.ts");
const nextConfig = read("next.config.ts");
const authService = read("src/lib/auth-service.ts");
const mpesaCallback = read("src/app/api/mpesa/callback/route.ts");
const portalInvite = read("src/lib/portal-invite.ts");
const rbac = read("src/lib/rbac.ts");
const appLayout = read("src/app/(app)/layout.tsx");
const studentsApi = read("src/app/api/students/route.ts");
const messagesRepo = read("src/lib/repositories/messages.ts");
const messageDeliveries = read("src/lib/repositories/message-deliveries.ts");
const messaging = read("src/lib/messaging.ts");
const messagingActions = read("src/app/(app)/messages/actions.ts");
const messagingStatusRoute = read("src/app/api/messaging/status/[provider]/route.ts");
const messageForm = read("src/components/message-form.tsx");
const messageDetailPage = read("src/app/(app)/messages/[id]/page.tsx");
const portalSettingsPage = read("src/app/(portal)/portal/settings/page.tsx");
const guardianDetailPage = read("src/app/(app)/guardians/[id]/page.tsx");
const guardianActions = read("src/app/(app)/guardians/[id]/actions.ts");
const messagingPreferencesForm = read("src/components/messaging-preferences-form.tsx");
const templateRegistryPage = read("src/app/(app)/messages/templates/page.tsx");
const templateRegistryActions = read("src/app/(app)/messages/templates/actions.ts");
const schema = read("prisma/schema.prisma");
const attendanceRepo = read("src/lib/repositories/attendance.ts");
const attendanceAction = read("src/app/(app)/attendance/actions.ts");
const attendancePage = read("src/app/(app)/attendance/page.tsx");
const portalRepo = read("src/lib/repositories/portal.ts");
const capitationRepo = read("src/lib/repositories/capitation.ts");
const capitationAction = read("src/app/(app)/capitation/actions.ts");
const capitationPage = read("src/app/(app)/capitation/page.tsx");
const timetableRepo = read("src/lib/repositories/timetable.ts");
const timetableAction = read("src/app/(app)/timetable/actions.ts");
const timetablePage = read("src/app/(app)/timetable/page.tsx");
const marketingHome = read("src/app/(marketing)/page.tsx");
const marketingLayout = read("src/app/(marketing)/layout.tsx");
const marketingLeadAction = read("src/app/(marketing)/contact/actions.ts");
const demoForm = read("src/components/marketing/demo-form.tsx");
const robotsRoute = read("src/app/robots.ts");
const blogRepo = read("src/lib/repositories/blog.ts");
const blogActions = read("src/app/(app)/admin/blog/actions.ts");
const blogAdminPage = read("src/app/(app)/admin/blog/page.tsx");
const blogPublicPage = read("src/app/(marketing)/blog/page.tsx");
const blogPostPage = read("src/app/(marketing)/blog/[slug]/page.tsx");
const blogBody = read("src/components/blog/post-body.tsx");
const blogForm = read("src/components/blog-post-form.tsx");
const blogImageRoute = read("src/app/api/blog/images/[id]/route.ts");
const blogValidator = read("src/lib/validators.ts");
const sitemapRoute = read("src/app/sitemap.ts");

console.log("\nSource controls\n");

expect(middleware.includes("Content-Security-Policy"), "CSP header is set");
expect(middleware.includes("frame-ancestors 'none'"), "CSP blocks framing");
expect(middleware.includes("'strict-dynamic'"), "CSP uses strict-dynamic scripts");
expect(middleware.includes("object-src 'none'"), "CSP blocks plugins");
expect(middleware.includes("X-Content-Type-Options"), "nosniff header is set");
expect(middleware.includes("Strict-Transport-Security"), "HSTS is configured");
expect(middleware.includes('requestHeaders.delete("x-tenant-slug")'), "client tenant header is stripped");

expect(session.includes("__Host-sid"), "session cookie uses the __Host- prefix");
expect(session.includes("httpOnly: true"), "session cookie is HttpOnly");
expect(session.includes('sameSite: "lax"'), "session cookie is SameSite=Lax");
expect(session.includes("hashToken"), "session tokens are hashed at rest");

expect(nextConfig.includes("poweredByHeader: false"), "X-Powered-By is disabled");
expect(authService.includes("verifyPassword"), "login verifies password hashes");
expect(authService.includes("rateLimit"), "login is rate limited");
expect(mpesaCallback.includes("MPESA_CALLBACK_SECRET"), "M-Pesa callbacks require a shared secret");
expect(mpesaCallback.includes("timingSafeEqual"), "M-Pesa secret comparison is constant time");
expect(mpesaCallback.includes("x-tenant-slug"), "M-Pesa tenant comes from the resolved host");

expect(
  messaging.includes("normalizePhone") && messaging.includes("return `+${digits}`"),
  "SMS and WhatsApp numbers are normalized to E.164",
);
expect(
  messaging.includes("maskPhone(input.to)") && !messaging.includes("${input.body}"),
  "development provider logs mask the phone and never print the message body",
);
expect(
  messaging.includes("NODE_ENV === \"production\"") &&
    messaging.includes("unconfigured"),
  "production never silently falls back to the console sender",
);
expect(
  messaging.includes("SMS_PROVIDER") &&
    messaging.includes("WHATSAPP_PROVIDER") &&
    messaging.includes("https://api.africastalking.com") &&
    messaging.includes("https://graph.facebook.com") &&
    messaging.includes("https://api.twilio.com"),
  "SMS and WhatsApp use the configured real provider endpoints",
);
expect(
  messagingActions.includes("dispatchMessage") &&
    messagingActions.includes("message.dispatch") &&
    messagingActions.includes("retryFailedDeliveries") &&
    messagingActions.includes("message.delivery_retry"),
  "approval dispatches copies and retries are audited",
);
expect(
  messagingStatusRoute.includes("createHmac") &&
    messagingStatusRoute.includes("timingSafeEqual") &&
    messagingStatusRoute.includes("x-tenant-slug") &&
    messagingStatusRoute.includes("x-hub-signature-256") &&
    messagingStatusRoute.includes("x-twilio-signature") &&
    messagingStatusRoute.includes("MESSAGING_STATUS_SECRET"),
  "delivery webhooks verify signatures and resolve the tenant from the host",
);
expect(
  messageDeliveries.includes("MAX_DELIVERY_RECIPIENTS") &&
    messageDeliveries.includes("tenantId: input.tenantId") &&
    messageDeliveries.includes("provider: input.provider") &&
    messageDeliveries.includes("sanitizeProviderError"),
  "delivery rows are tenant- and provider-scoped and provider errors are redacted",
);
expect(
  messageForm.includes('name="sendSms"') &&
    messageForm.includes('name="sendWhatsapp"') &&
    messageDetailPage.includes("SMS &amp; WhatsApp copies"),
  "staff can choose channels and see per-recipient delivery results",
);
expect(
  messaging.includes("buildMetaTemplatePayload") &&
    messaging.includes('type: "template"') &&
    messaging.includes("ContentSid") &&
    messaging.includes("templateParamError"),
  "WhatsApp templates use business-initiated provider payloads with validated parameters",
);
expect(
  messagesRepo.includes("where: { id: input.whatsappTemplateId, tenantId, isActive: true }") &&
    messagesRepo.includes("whatsappTemplateName") &&
    messagesRepo.includes("whatsappTemplateParams"),
  "the selected template is tenant-scoped and snapshotted onto the message",
);
expect(
  messageDeliveries.includes("optOutReason") &&
    messageDeliveries.includes("smsOptOut") &&
    messageDeliveries.includes("whatsappOptOut") &&
    messaging.includes("Guardian opted out"),
  "dispatch enforces per-channel guardian opt-outs",
);
expect(
  messageForm.includes("Approved WhatsApp template") &&
    guardianDetailPage.includes("Messaging preferences") &&
    guardianActions.includes("guardian.messaging_preferences_updated") &&
    portalSettingsPage.includes("Message preferences") &&
    messagingPreferencesForm.includes("Stop SMS copies") &&
    messagingPreferencesForm.includes("Stop WhatsApp copies"),
  "staff and parents can manage messaging preferences through audited forms",
);
expect(
  templateRegistryPage.includes("WhatsApp templates") &&
    templateRegistryActions.includes("can(context.session.role, \"messages:approve\")") &&
    templateRegistryActions.includes("message.template_created") &&
    templateRegistryActions.includes("message.template_toggled"),
  "template registration is admin-only and audited",
);

const sourceFiles = walk(join(root, "src"));
const dangerous = sourceFiles.filter((file) => {
  const contents = readFileSync(file, "utf8");
  return contents.includes("dangerouslySetInnerHTML") || /\beval\s*\(/.test(contents);
});
expect(dangerous.length === 0, "no dangerouslySetInnerHTML or eval in src", dangerous.join(", "));

console.log("\nPortal and messaging controls\n");

expect(portalInvite.includes('createHash("sha256")'), "guardian invite tokens are hashed at rest");
expect(portalInvite.includes("randomBytes(32)"), "guardian invite tokens are unguessable");
expect(portalInvite.includes("acceptedAt") && portalInvite.includes("revokedAt") && portalInvite.includes("expiresAt"), "guardian invites can be consumed, revoked and expired");
expect(portalInvite.includes("tenantId !== input.tenantId"), "guardian invites are bound to one tenant");
expect(portalInvite.includes("INVITE_RACE"), "invite acceptance is claimed atomically");
expect(rbac.includes('PARENT: ["portal:read"]'), "parents receive only the portal permission");
expect(appLayout.includes('session.role === "PARENT"'), "parents are kept out of the staff workspace");
expect(studentsApi.includes('can(session.role, "students:read")'), "the student API enforces students:read");
expect(messagesRepo.includes("message.createdByUserId === approverId"), "message authors cannot approve their own work");
expect(messagesRepo.includes('status: "PENDING"') && messagesRepo.includes("changed while"), "message status changes are race-guarded");

console.log("\nAttendance controls\n");

expect(schema.includes("@@unique([studentId, date])"), "one attendance row per learner per day");
expect(schema.includes("@@index([tenantId, schoolClassId, date])"), "attendance is indexed for class registers");
expect(attendanceRepo.includes("tenantId, schoolClassId, date: dateKeyToDate(dateKey)"), "register reads are tenant and class scoped");
expect(attendanceRepo.includes("input.date > today"), "future registers are refused");
expect(attendanceRepo.includes("prisma.attendance.upsert") && attendanceRepo.includes("studentId_date"), "saving again corrects the same day");
expect(attendanceRepo.includes("roster.has(entry.studentId)"), "learners must belong to the marked class");
expect(attendanceAction.includes('action: "attendance.mark"'), "register saves are audited");
expect(attendanceAction.includes('can(session.role, "attendance:write")'), "register writes enforce attendance:write");
expect(attendancePage.includes('can(session.role, "attendance:read")'), "register reads enforce attendance:read");
expect(rbac.includes('"attendance:read"') && rbac.includes('"attendance:write"'), "attendance permissions are defined");
expect(portalRepo.includes("getPortalChildAttendance") && portalRepo.includes("where: { guardianId, studentId, student: { tenantId } }"), "portal attendance is resolved through the guardian link");

console.log("\nCapitation controls\n");

expect(schema.includes("model CapitationRate"), "capitation rate model exists");
expect(schema.includes("model CapitationDisbursement"), "capitation disbursement model exists");
expect(schema.includes("@@unique([tenantId, academicYearId, level])"), "capitation rates are unique per year and level");
expect(schema.includes("@@unique([tenantId, reference])"), "capitation disbursement references are unique per tenant");
expect(capitationRepo.includes('schoolCategory !== "PUBLIC"'), "capitation is restricted to public schools");
expect(capitationRepo.includes("A disbursement date cannot be in the future."), "future capitation disbursements are refused");
expect(capitationRepo.includes("active learners in level × rate per learner") || capitationRepo.includes("expectedCents = learners * rateCents"), "expected capitation is derived from learner count and rate");
expect(capitationAction.includes('contextFor("capitation:write")') && capitationAction.includes("can(context.session.role, permission)"), "capitation writes enforce capitation:write");
expect(capitationAction.includes('action: "capitation.rate.save"'), "capitation rate changes are audited");
expect(capitationAction.includes('action: "capitation.disbursement.record"'), "capitation disbursements are audited");
expect(capitationPage.includes('can(session.role, "capitation:read")'), "capitation page enforces capitation:read");
expect(rbac.includes('"capitation:read"') && rbac.includes('"capitation:write"'), "capitation permissions are defined");
expect(!capitationRepo.includes("paidCents") && !capitationRepo.includes("invoiceId"), "capitation code does not touch parent fee balances");

console.log("\nTimetable controls\n");

expect(schema.includes("model Subject"), "subject model exists");
expect(schema.includes("model TimetablePeriod"), "timetable period model exists");
expect(schema.includes("model TimetableSlot"), "timetable slot model exists");
expect(schema.includes("@@unique([tenantId, academicYearId, schoolClassId, dayOfWeek, timetablePeriodId])"), "a class has one lesson per day and period in an academic year");
expect(schema.includes("academicYearId    String") && schema.includes("academicYear    AcademicYear    @relation"), "timetable lessons are versioned by academic year");
expect(timetableRepo.includes("academicYearId: input.academicYearId"), "lesson writes are scoped to the chosen academic year");
expect(timetableRepo.includes("listTimetableYears"), "timetable years are listed for the tenant");
expect(timetablePage.includes('name="year"') && timetablePage.includes("listTimetableYears"), "the timetable page switches academic year");
expect(timetableAction.includes("academicYearId") && timetableAction.includes("Academic year not found."), "lesson actions require an academic year in the tenant");
expect(schema.includes("startMinute") && schema.includes("endMinute"), "periods store numeric start and end times");
expect(timetableRepo.includes("where: { id: schoolClassId, tenantId }"), "class timetable reads are tenant scoped");
expect(timetableRepo.includes('role: "TEACHER"'), "timetable teachers must hold a TEACHER membership");
expect(timetableRepo.includes("This class already has a lesson in that period."), "class clashes are refused");
expect(timetableRepo.includes("That teacher is already booked"), "teacher clashes are refused");
expect(timetableRepo.includes("startMinute < period.endMinute") && timetableRepo.includes("period.startMinute < slot.timetablePeriod.endMinute"), "teacher clashes compare period times");
expect(timetableRepo.includes("That period overlaps"), "periods cannot overlap");
expect(timetableAction.includes('contextFor("timetable:write")') && timetableAction.includes("can(context.session.role, permission)"), "timetable writes enforce timetable:write");
expect(timetableAction.includes('action: "timetable.slot.save"') && timetableAction.includes('action: "timetable.slot.delete"'), "timetable lesson changes are audited");
expect(timetableAction.includes('action: "timetable.subject.save"') && timetableAction.includes('action: "timetable.period.save"'), "subject and period changes are audited");
expect(timetablePage.includes('can(session.role, "timetable:read")'), "timetable page enforces timetable:read");
expect(rbac.includes('"timetable:read"') && rbac.includes('"timetable:write"'), "timetable permissions are defined");
expect(portalRepo.includes("getPortalChildTimetable") && portalRepo.includes("where: { guardianId, studentId, student: { tenantId } }"), "portal timetable is resolved through the guardian link");
expect(!timetableRepo.includes("paidCents") && !timetableRepo.includes("invoiceId"), "timetable code does not touch parent fee balances");

console.log("\nMarketing controls\n");

const leadModel = schema.slice(
  schema.indexOf("model MarketingLead"),
  schema.indexOf("model MarketingLead") + 800,
);
expect(schema.includes("model MarketingLead"), "platform marketing leads have their own model");
expect(
  leadModel.length > 0 && !leadModel.includes("tenantId"),
  "marketing leads are platform-level, not tenant scoped",
);
expect(
  marketingHome.includes("getResolvedTenantSlug") && marketingHome.includes("redirect"),
  "a school host still redirects to the staff app",
);
expect(
  marketingLayout.includes("robots: { index: true, follow: true }"),
  "marketing pages are indexable while the app stays noindex",
);
expect(
  marketingLeadAction.includes("rateLimit") && marketingLeadAction.includes("RATE_LIMITS.leadPerIp"),
  "public demo requests are rate limited per IP",
);
expect(marketingLeadAction.includes("company_website"), "the demo form has a bot honeypot");
expect(
  !marketingLeadAction.includes("tenantId") && !marketingLeadAction.includes("getCurrentTenant"),
  "public enquiries never resolve a tenant",
);
expect(
  demoForm.includes('name="company_website"') && demoForm.includes("autoComplete=\"off\""),
  "the honeypot field stays hidden and autocomplete-free",
);
expect(
  nextConfig.includes("/features.html") && nextConfig.includes("/pricing.html"),
  "the familiar .html marketing URLs are rewritten",
);
expect(
  robotsRoute.includes('"/portal"') && robotsRoute.includes('"/dashboard"'),
  "robots.txt keeps the app and portal out of search engines",
);

console.log("\nBlog controls\n");

const blogModel = schema.slice(
  schema.indexOf("model BlogPost"),
  schema.indexOf("model BlogPost") + 800,
);
expect(schema.includes("model BlogPost"), "the platform has a blog post model");
expect(
  blogModel.length > 0 && !blogModel.includes("tenantId"),
  "blog posts are platform-level, not tenant scoped",
);
expect(
  blogModel.includes("slug") && blogModel.includes("@unique"),
  "blog post slugs are unique",
);
expect(
  rbac.includes('"blog:read"') && rbac.includes('"blog:write"'),
  "blog permissions are defined in RBAC",
);
expect(
  blogActions.includes('can(context.session.role, "blog:write")'),
  "every blog write action checks blog:write",
);
expect(
  blogActions.includes('"blog.post_created"') &&
    blogActions.includes('"blog.post_updated"') &&
    blogActions.includes('"blog.post_published"') &&
    blogActions.includes('"blog.post_unpublished"') &&
    blogActions.includes('"blog.post_deleted"'),
  "blog create, edit, publish and delete are audited",
);
expect(
  blogRepo.includes("status: PUBLISHED") && blogRepo.includes("publishedAt: { not: null }"),
  "public blog queries only return published posts",
);
expect(
  blogPublicPage.includes("getPublished") ||
    (blogPublicPage.includes("listPublishedPosts") && blogRepo.includes("status: PUBLISHED")),
  "the public blog reads through the published-only repository",
);
expect(
  !blogBody.includes("dangerouslySetInnerHTML") && !blogBody.includes("<script"),
  "blog bodies are rendered as React text, never raw HTML",
);
expect(
  blogPostPage.includes("alternates: { canonical: url }") &&
    blogPostPage.includes("openGraph: {"),
  "blog posts publish their own canonical and social metadata",
);
expect(
  blogForm.includes("useActionState") && blogForm.includes('name="status"'),
  "the CMS form goes through the validated server action",
);
expect(
  blogAdminPage.includes('can(session.role, "blog:read")'),
  "the blog CMS page enforces blog:read",
);
const blogImageModel = schema.slice(
  schema.indexOf("model BlogImage"),
  schema.indexOf("model BlogImage") + 700,
);
expect(
  schema.includes("model BlogImage") &&
    blogImageModel.includes("data") &&
    blogImageModel.includes("Bytes") &&
    blogImageModel.includes("mimeType"),
  "blog images are stored by the platform, not linked from elsewhere",
);
expect(
  blogActions.includes("sniffImageMime") &&
    blogActions.includes("MAX_BLOG_IMAGE_BYTES") &&
    blogActions.includes("isBlogImageMime"),
  "blog uploads sniff the file, cap the size and allow only raster types",
);
expect(
  !blogActions.includes("image/svg") && !blogActions.includes('"svg"'),
  "blog uploads refuse SVG, which can carry script",
);
expect(
  blogActions.includes("blog.image_uploaded"),
  "blog image uploads are audited",
);
expect(
  blogImageRoute.includes('"X-Content-Type-Options": "nosniff"') &&
    blogImageRoute.includes("immutable"),
  "served blog images set nosniff and immutable caching",
);
expect(
  blogBody.includes("isSafeImageUrl") && blogBody.includes("src={block.src}"),
  "blog body images are URL-checked before rendering",
);
expect(
  blogForm.includes("uploadBlogImageAction") && blogForm.includes("Insert image"),
  "the CMS can upload and place images",
);
expect(
  blogValidator.includes("isSafeImageUrl") && blogValidator.includes("coverImageUrl"),
  "cover images must be same-origin uploads",
);
expect(
  nextConfig.includes("/blog.html"),
  "the familiar /blog.html URL is rewritten",
);
expect(robotsRoute.includes('"/admin"'), "robots.txt keeps the blog CMS out of search engines");
expect(
  sitemapRoute.includes("/blog") &&
    sitemapRoute.includes("prisma.blogPost") &&
    sitemapRoute.includes("findMany"),
  "the sitemap lists the blog and published posts",
);

console.log("\nDatabase invariants\n");

async function main() {
  const prisma = new PrismaClient();

  try {
    const studentsWithoutTenant = await prisma.student.count({ where: { tenantId: "" } });
    const guardiansWithoutTenant = await prisma.guardian.count({ where: { tenantId: "" } });
    expect(
      studentsWithoutTenant === 0 && guardiansWithoutTenant === 0,
      "every student and guardian carries a tenant id",
    );

    const crossLinks = await prisma.$queryRaw<Array<{ c: bigint | number }>>`
      SELECT COUNT(*) AS c FROM StudentGuardian sg
      JOIN Student s ON s.id = sg.studentId
      JOIN Guardian g ON g.id = sg.guardianId
      WHERE s.tenantId <> g.tenantId`;
    expect(Number(crossLinks[0]?.c ?? 0) === 0, "no guardian link crosses tenants");

    const crossClasses = await prisma.$queryRaw<Array<{ c: bigint | number }>>`
      SELECT COUNT(*) AS c FROM Student s
      JOIN SchoolClass c ON c.id = s.schoolClassId
      WHERE c.tenantId <> s.tenantId`;
    expect(Number(crossClasses[0]?.c ?? 0) === 0, "no student is in another tenant's class");

    const crossCampuses = await prisma.$queryRaw<Array<{ c: bigint | number }>>`
      SELECT COUNT(*) AS c FROM Student s
      JOIN Campus c ON c.id = s.campusId
      WHERE c.tenantId <> s.tenantId`;
    expect(Number(crossCampuses[0]?.c ?? 0) === 0, "no student is on another tenant's campus");

    const crossInvoices = await prisma.$queryRaw<Array<{ c: bigint | number }>>`
      SELECT COUNT(*) AS c FROM Invoice i
      JOIN Student s ON s.id = i.studentId
      WHERE s.tenantId <> i.tenantId`;
    expect(Number(crossInvoices[0]?.c ?? 0) === 0, "no invoice crosses tenants");

    const crossPayments = await prisma.$queryRaw<Array<{ c: bigint | number }>>`
      SELECT COUNT(*) AS c FROM Payment p
      JOIN Student s ON s.id = p.studentId
      WHERE s.tenantId <> p.tenantId`;
    expect(Number(crossPayments[0]?.c ?? 0) === 0, "no payment crosses tenants");

    const crossPaymentInvoices = await prisma.$queryRaw<Array<{ c: bigint | number }>>`
      SELECT COUNT(*) AS c FROM Payment p
      JOIN Invoice i ON i.id = p.invoiceId
      WHERE i.tenantId <> p.tenantId`;
    expect(Number(crossPaymentInvoices[0]?.c ?? 0) === 0, "no payment points at another tenant's invoice");

    const crossMpesaPayments = await prisma.$queryRaw<Array<{ c: bigint | number }>>`
      SELECT COUNT(*) AS c FROM MpesaTransaction m
      JOIN Payment p ON p.id = m.paymentId
      WHERE p.tenantId <> m.tenantId`;
    expect(Number(crossMpesaPayments[0]?.c ?? 0) === 0, "no M-Pesa receipt is matched to another tenant's payment");

    const mpesaStatuses = new Set(["UNMATCHED", "MATCHED", "IGNORED", "REVERSED"]);
    const mpesaRows = await prisma.mpesaTransaction.findMany({ select: { status: true } });
    const badMpesa = mpesaRows.filter((row) => !mpesaStatuses.has(row.status));
    expect(badMpesa.length === 0, "every M-Pesa receipt uses a known status", `${badMpesa.length} unknown`);

    const inconsistentMpesa = await prisma.$queryRaw<Array<{ c: bigint | number }>>`
      SELECT COUNT(*) AS c FROM MpesaTransaction
      WHERE (status = 'MATCHED' AND paymentId IS NULL)
         OR (status <> 'MATCHED' AND paymentId IS NOT NULL)`;
    expect(
      Number(inconsistentMpesa[0]?.c ?? 0) === 0,
      "M-Pesa matches and payments agree",
    );

    const roles = new Set(["SUPER_ADMIN", "TENANT_ADMIN", "BURSAR", "TEACHER", "PARENT"]);
    const memberships = await prisma.membership.findMany({ select: { role: true } });
    const badRoles = memberships.filter((membership) => !roles.has(membership.role));
    expect(badRoles.length === 0, "every membership uses a known role", `${badRoles.length} unknown roles`);

    const messageStatuses = new Set(["DRAFT", "PENDING", "APPROVED", "REJECTED"]);
    const messages = await prisma.message.findMany({
      select: {
        status: true,
        channels: true,
        createdByUserId: true,
        approvedByUserId: true,
        approvedAt: true,
        rejectionReason: true,
      },
    });
    const badMessageStatuses = messages.filter((message) => !messageStatuses.has(message.status));
    expect(badMessageStatuses.length === 0, "every message uses a known status", `${badMessageStatuses.length} unknown`);

    const knownChannels = new Set(["PORTAL", "SMS", "WHATSAPP"]);
    const badChannels = messages.filter((message) =>
      message.channels
        .split(",")
        .map((channel) => channel.trim())
        .some((channel) => !knownChannels.has(channel)),
    );
    expect(
      badChannels.length === 0,
      "every message uses only portal, SMS or WhatsApp channels",
      `${badChannels.length} unknown`,
    );

    const badApprovals = messages.filter(
      (message) =>
        (message.status === "APPROVED" &&
          (!message.approvedByUserId || !message.approvedAt)) ||
        ((message.status === "DRAFT" || message.status === "PENDING") &&
          (message.approvedByUserId || message.approvedAt)) ||
        (message.status === "REJECTED" && !message.rejectionReason),
    );
    expect(badApprovals.length === 0, "message approval state is consistent", `${badApprovals.length} inconsistent`);

    const selfApproved = messages.filter(
      (message) =>
        message.approvedByUserId &&
        message.approvedByUserId === message.createdByUserId,
    );
    expect(selfApproved.length === 0, "no message is approved by its author", `${selfApproved.length} self-approved`);

    const crossMessageClasses = await prisma.$queryRaw<Array<{ c: bigint | number }>>`
      SELECT COUNT(*) AS c FROM Message m
      JOIN SchoolClass c ON c.id = m.schoolClassId
      WHERE c.tenantId <> m.tenantId`;
    expect(Number(crossMessageClasses[0]?.c ?? 0) === 0, "no message targets another tenant's class");

    const crossMessageStudents = await prisma.$queryRaw<Array<{ c: bigint | number }>>`
      SELECT COUNT(*) AS c FROM Message m
      JOIN Student s ON s.id = m.studentId
      WHERE s.tenantId <> m.tenantId`;
    expect(Number(crossMessageStudents[0]?.c ?? 0) === 0, "no message targets another tenant's learner");

    const crossMessageReads = await prisma.$queryRaw<Array<{ c: bigint | number }>>`
      SELECT COUNT(*) AS c FROM MessageRead r
      JOIN Message m ON m.id = r.messageId
      WHERE m.tenantId <> r.tenantId`;
    expect(Number(crossMessageReads[0]?.c ?? 0) === 0, "no read receipt crosses tenants");

    const deliveryStatuses = new Set([
      "PENDING",
      "SENT",
      "DELIVERED",
      "FAILED",
      "SKIPPED",
    ]);
    const deliveryChannels = new Set(["SMS", "WHATSAPP"]);
    const deliveryProviders = new Set([
      "console",
      "africastalking",
      "twilio",
      "meta",
    ]);
    const deliveries = await prisma.messageDelivery.findMany({
      select: {
        channel: true,
        status: true,
        phone: true,
        provider: true,
        error: true,
      },
    });
    expect(
      deliveries.every((row) => deliveryChannels.has(row.channel)),
      "every delivery is SMS or WhatsApp",
    );
    expect(
      deliveries.every((row) => deliveryStatuses.has(row.status)),
      "every delivery uses a known status",
    );
    expect(
      deliveries.every((row) => row.provider === null || deliveryProviders.has(row.provider)),
      "every delivery records a known provider",
    );
    expect(
      deliveries.every((row) => row.phone === "" || /^\+\d{10,15}$/.test(row.phone)),
      "every delivery stores an E.164 phone number",
    );
    expect(
      deliveries
        .filter((row) => row.status === "FAILED")
        .every((row) => Boolean(row.error)),
      "every failed delivery records why it failed",
    );

    const crossMessageDeliveries = await prisma.$queryRaw<Array<{ c: bigint | number }>>`
      SELECT COUNT(*) AS c FROM MessageDelivery d
      JOIN Message m ON m.id = d.messageId
      JOIN Guardian g ON g.id = d.guardianId
      WHERE d.tenantId <> m.tenantId OR d.tenantId <> g.tenantId`;
    expect(
      Number(crossMessageDeliveries[0]?.c ?? 0) === 0,
      "no delivery crosses tenants",
    );

    const crossMessageTemplates = await prisma.$queryRaw<Array<{ c: bigint | number }>>`
      SELECT COUNT(*) AS c FROM Message m
      JOIN WhatsAppTemplate t ON t.id = m.whatsappTemplateId
      WHERE m.tenantId <> t.tenantId`;
    expect(
      Number(crossMessageTemplates[0]?.c ?? 0) === 0,
      "no message uses another tenant's WhatsApp template",
    );

    const duplicatedTemplates = await prisma.$queryRaw<Array<{ c: bigint | number }>>`
      SELECT COUNT(*) AS c FROM (
        SELECT tenantId, name, language
        FROM WhatsAppTemplate
        GROUP BY tenantId, name, language
        HAVING COUNT(*) > 1
      )`;
    expect(
      Number(duplicatedTemplates[0]?.c ?? 0) === 0,
      "WhatsApp template names are unique per tenant and language",
    );

    const badGuardianAccounts = await prisma.$queryRaw<Array<{ c: bigint | number }>>`
      SELECT COUNT(*) AS c FROM Guardian g
      JOIN User u ON u.id = g.userId
      LEFT JOIN Membership m ON m.userId = u.id AND m.tenantId = g.tenantId
      WHERE m.id IS NULL OR m.role <> 'PARENT'`;
    expect(
      Number(badGuardianAccounts[0]?.c ?? 0) === 0,
      "every linked guardian account holds only a PARENT membership",
    );

    const attendanceStatuses = new Set(["PRESENT", "ABSENT", "LATE", "EXCUSED"]);
    const attendanceRows = await prisma.attendance.findMany({ select: { status: true, date: true } });
    const badAttendance = attendanceRows.filter((row) => !attendanceStatuses.has(row.status));
    expect(badAttendance.length === 0, "every attendance row uses a known status", `${badAttendance.length} unknown`);

    const unnormalisedDates = attendanceRows.filter(
      (row) => row.date.toISOString().slice(11) !== "00:00:00.000Z",
    );
    expect(
      unnormalisedDates.length === 0,
      "attendance dates are stored at UTC midnight",
      `${unnormalisedDates.length} unnormalised`,
    );

    const crossAttendanceStudents = await prisma.$queryRaw<Array<{ c: bigint | number }>>`
      SELECT COUNT(*) AS c FROM Attendance a
      JOIN Student s ON s.id = a.studentId
      WHERE s.tenantId <> a.tenantId`;
    expect(
      Number(crossAttendanceStudents[0]?.c ?? 0) === 0,
      "no attendance row points at another tenant's learner",
    );

    const crossAttendanceClasses = await prisma.$queryRaw<Array<{ c: bigint | number }>>`
      SELECT COUNT(*) AS c FROM Attendance a
      JOIN SchoolClass c ON c.id = a.schoolClassId
      WHERE c.tenantId <> a.tenantId`;
    expect(
      Number(crossAttendanceClasses[0]?.c ?? 0) === 0,
      "no attendance row points at another tenant's class",
    );

    const duplicateAttendance = await prisma.$queryRaw<Array<{ c: bigint | number }>>`
      SELECT COUNT(*) AS c FROM (
        SELECT studentId, date FROM Attendance GROUP BY studentId, date HAVING COUNT(*) > 1
      )`;
    expect(
      Number(duplicateAttendance[0]?.c ?? 0) === 0,
      "no learner has two attendance rows for the same day",
    );

    const capitationRateStatuses = new Set(["PP", "PRIMARY", "JSS", "SECONDARY"]);
    const capRates = await prisma.capitationRate.findMany({ select: { level: true, amountCentsPerLearner: true, currency: true } });
    expect(
      capRates.every((row) => capitationRateStatuses.has(row.level) && row.amountCentsPerLearner > 0 && row.currency.length === 3),
      "capitation rates use known levels and valid amounts",
    );
    const capDisbursements = await prisma.capitationDisbursement.findMany({ select: { level: true, amountCents: true, reference: true } });
    expect(
      capDisbursements.every((row) => capitationRateStatuses.has(row.level) && row.amountCents > 0 && row.reference.trim().length > 0),
      "capitation disbursements use known levels and valid amounts",
    );
    const crossCapRates = await prisma.$queryRaw<Array<{ c: bigint | number }>>`
      SELECT COUNT(*) AS c FROM CapitationRate r
      JOIN AcademicYear y ON y.id = r.academicYearId
      WHERE y.tenantId <> r.tenantId`;
    expect(Number(crossCapRates[0]?.c ?? 0) === 0, "no capitation rate points at another tenant's academic year");
    const crossCapDisbursements = await prisma.$queryRaw<Array<{ c: bigint | number }>>`
      SELECT COUNT(*) AS c FROM CapitationDisbursement d
      JOIN AcademicYear y ON y.id = d.academicYearId
      WHERE y.tenantId <> d.tenantId`;
    expect(Number(crossCapDisbursements[0]?.c ?? 0) === 0, "no capitation disbursement points at another tenant's academic year");

    const timetableDays = new Set([1, 2, 3, 4, 5]);
    const scheduleSlots = await prisma.timetableSlot.findMany({ select: { dayOfWeek: true } });
    expect(
      scheduleSlots.every((row) => timetableDays.has(row.dayOfWeek)),
      "timetable lessons use school days",
    );

    const timetablePeriodRows = await prisma.timetablePeriod.findMany({
      select: { startMinute: true, endMinute: true },
    });
    expect(
      timetablePeriodRows.every(
        (row) => row.startMinute >= 0 && row.endMinute <= 1440 && row.startMinute < row.endMinute,
      ),
      "timetable periods have valid start and end times",
    );

    const overlappingPeriods = await prisma.$queryRaw<Array<{ c: bigint | number }>>`
      SELECT COUNT(*) AS c FROM TimetablePeriod p
      JOIN TimetablePeriod q
        ON q.tenantId = p.tenantId AND q.id <> p.id
       AND p.startMinute < q.endMinute AND q.startMinute < p.endMinute`;
    expect(
      Number(overlappingPeriods[0]?.c ?? 0) === 0,
      "periods within a tenant do not overlap",
    );

    const duplicateClassSlots = await prisma.$queryRaw<Array<{ c: bigint | number }>>`
      SELECT COUNT(*) AS c FROM (
        SELECT tenantId, academicYearId, schoolClassId, dayOfWeek, timetablePeriodId
        FROM TimetableSlot
        GROUP BY tenantId, academicYearId, schoolClassId, dayOfWeek, timetablePeriodId
        HAVING COUNT(*) > 1
      )`;
    expect(
      Number(duplicateClassSlots[0]?.c ?? 0) === 0,
      "no class is double-booked in the same period of an academic year",
    );

    const crossSlotYears = await prisma.$queryRaw<Array<{ c: bigint | number }>>`
      SELECT COUNT(*) AS c FROM TimetableSlot s
      JOIN AcademicYear y ON y.id = s.academicYearId
      WHERE y.tenantId <> s.tenantId`;
    expect(
      Number(crossSlotYears[0]?.c ?? 0) === 0,
      "no timetable lesson points at another tenant's academic year",
    );

    const teacherOverlaps = await prisma.$queryRaw<Array<{ c: bigint | number }>>`
      SELECT COUNT(*) AS c FROM TimetableSlot s
      JOIN TimetableSlot t
        ON t.tenantId = s.tenantId
       AND t.academicYearId = s.academicYearId
       AND t.teacherUserId = s.teacherUserId
       AND t.dayOfWeek = s.dayOfWeek
       AND t.id <> s.id
      JOIN TimetablePeriod p ON p.id = s.timetablePeriodId
      JOIN TimetablePeriod q ON q.id = t.timetablePeriodId
      WHERE s.teacherUserId IS NOT NULL
        AND p.startMinute < q.endMinute AND q.startMinute < p.endMinute`;
    expect(
      Number(teacherOverlaps[0]?.c ?? 0) === 0,
      "no teacher is booked in overlapping periods in one academic year",
    );

    const crossSlotClasses = await prisma.$queryRaw<Array<{ c: bigint | number }>>`
      SELECT COUNT(*) AS c FROM TimetableSlot s
      JOIN SchoolClass c ON c.id = s.schoolClassId
      WHERE c.tenantId <> s.tenantId`;
    expect(
      Number(crossSlotClasses[0]?.c ?? 0) === 0,
      "no timetable lesson points at another tenant's class",
    );

    const crossSlotSubjects = await prisma.$queryRaw<Array<{ c: bigint | number }>>`
      SELECT COUNT(*) AS c FROM TimetableSlot s
      JOIN Subject x ON x.id = s.subjectId
      WHERE x.tenantId <> s.tenantId`;
    expect(
      Number(crossSlotSubjects[0]?.c ?? 0) === 0,
      "no timetable lesson points at another tenant's subject",
    );

    const crossSlotPeriods = await prisma.$queryRaw<Array<{ c: bigint | number }>>`
      SELECT COUNT(*) AS c FROM TimetableSlot s
      JOIN TimetablePeriod p ON p.id = s.timetablePeriodId
      WHERE p.tenantId <> s.tenantId`;
    expect(
      Number(crossSlotPeriods[0]?.c ?? 0) === 0,
      "no timetable lesson points at another tenant's period",
    );

    const unaffiliatedTeachers = await prisma.$queryRaw<Array<{ c: bigint | number }>>`
      SELECT COUNT(*) AS c FROM TimetableSlot s
      LEFT JOIN Membership m
        ON m.userId = s.teacherUserId AND m.tenantId = s.tenantId AND m.role = 'TEACHER'
      WHERE s.teacherUserId IS NOT NULL AND m.id IS NULL`;
    expect(
      Number(unaffiliatedTeachers[0]?.c ?? 0) === 0,
      "every timetable teacher holds a TEACHER membership in that tenant",
    );

    const postStatuses = new Set(["DRAFT", "PUBLISHED"]);
    const posts = await prisma.blogPost.findMany({
      select: { status: true, publishedAt: true, slug: true, coverImageUrl: true },
    });
    expect(
      posts.every((post) => postStatuses.has(post.status)),
      "every blog post uses a known status",
    );
    expect(
      posts
        .filter((post) => post.status === "PUBLISHED")
        .every((post) => post.publishedAt !== null),
      "every published post has a publish date",
    );
    expect(
      posts
        .filter((post) => post.status === "DRAFT")
        .every((post) => post.publishedAt === null),
      "drafts do not keep a public publish date",
    );

    const duplicateSlugs = await prisma.$queryRaw<Array<{ c: bigint | number }>>`
      SELECT COUNT(*) AS c FROM (
        SELECT slug FROM BlogPost GROUP BY slug HAVING COUNT(*) > 1
      )`;
    expect(Number(duplicateSlugs[0]?.c ?? 0) === 0, "no blog post shares a slug");

    expect(
      posts.every(
        (post) =>
          post.coverImageUrl === null ||
          (post.coverImageUrl.startsWith("/") && !post.coverImageUrl.startsWith("//")),
      ),
      "every cover image is a same-origin path",
    );

    const imageTypes = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
    const images = await prisma.blogImage.findMany({
      select: { mimeType: true, sizeBytes: true, data: true },
    });
    expect(
      images.every((image) => imageTypes.has(image.mimeType)),
      "every stored blog image uses an allowed raster type",
    );
    expect(
      images.every((image) => image.sizeBytes === image.data.length),
      "every stored blog image records its true byte size",
    );
  } finally {
    await prisma.$disconnect();
  }

  console.log("");
  if (failures.length > 0) {
    console.error(`${failures.length} security check(s) failed.`);
    process.exit(1);
  }
  console.log("All security checks passed.");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
