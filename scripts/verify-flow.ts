import { PrismaClient } from "@prisma/client";
import { createHash, randomBytes } from "node:crypto";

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
      userAgent: "verify-flow",
    },
  });
  return token;
}

async function get(path: string, token: string) {
  const response = await fetch(`${base}${path}`, {
    headers: { cookie: `sid=${token}` },
    redirect: "manual",
    signal: AbortSignal.timeout(120_000),
  });
  return { status: response.status, body: await response.text() };
}

async function main() {
  const tenant = await prisma.tenant.findUniqueOrThrow({ where: { slug: "kianda" } });
  const admin = await sessionFor("admin@kianda.ac.ke", tenant.id);
  const teacher = await sessionFor("teacher@kianda.ac.ke", tenant.id);
  const bursar = await sessionFor("bursar@kianda.ac.ke", tenant.id);
  const sessions = [admin, teacher, bursar];

  const dashboard = await get("/dashboard", admin);
  check("dashboard renders for admin", dashboard.status === 200 && dashboard.body.includes("Dashboard"));
  check("dashboard shows tenant name", dashboard.body.includes("Kianda School"));

  const students = await get("/students", admin);
  check("student list renders", students.status === 200 && students.body.includes("KIA-2026-001"));

  const student = await prisma.student.findFirstOrThrow({ where: { tenantId: tenant.id } });
  const detail = await get(`/students/${student.id}`, admin);
  check("student detail renders", detail.status === 200 && detail.body.includes("Guardians"));

  const guardians = await get("/guardians", admin);
  check("guardian directory renders", guardians.status === 200 && guardians.body.includes("Wanjiru"));

  const audit = await get("/audit", admin);
  check("admin can read audit log", audit.status === 200 && audit.body.includes("system.seed"));

  const security = await get("/security", admin);
  check("security page renders", security.status === 200 && security.body.includes("Security posture"));

  const teacherAudit = await get("/audit", teacher);
  check(
    "teacher is denied the audit log",
    teacherAudit.status === 200 && teacherAudit.body.includes("Access denied"),
  );

  const api = await get("/api/students", admin);
  const apiJson = JSON.parse(api.body) as { data: unknown[]; meta: { total: number } };
  check("student API returns tenant data", api.status === 200 && apiJson.meta.total >= 16);

  // ---- Fees module -------------------------------------------------------
  const fees = await get("/fees", admin);
  check("fees overview renders", fees.status === 200 && fees.body.includes("Collection rate"));

  const feeItemsPage = await get("/fees/items", admin);
  check("fee item page lists the seeded structure", feeItemsPage.status === 200 && feeItemsPage.body.includes("Tuition"));

  const invoicesPage = await get("/fees/invoices", admin);
  check("invoice list renders", invoicesPage.status === 200 && invoicesPage.body.includes("INV-2026"));

  const paymentsPage = await get("/fees/payments", admin);
  check("payment list renders", paymentsPage.status === 200 && paymentsPage.body.includes("RCT-2026"));

  const invoice = await prisma.invoice.findFirstOrThrow({
    where: { tenantId: tenant.id },
    orderBy: { invoiceNo: "asc" },
  });
  const invoiceDetail = await get(`/fees/invoices/${invoice.id}`, admin);
  check(
    "invoice detail renders",
    invoiceDetail.status === 200 && invoiceDetail.body.includes(invoice.invoiceNo),
    `status ${invoiceDetail.status}`,
  );

  const statement = await get(`/fees/students/${student.id}`, admin);
  check(
    "learner fee statement renders",
    statement.status === 200 && statement.body.includes("Fee statement"),
    `status ${statement.status}`,
  );

  const teacherFees = await get("/fees", teacher);
  check(
    "teacher is denied the fees module",
    teacherFees.status === 200 && teacherFees.body.includes("Access denied"),
  );

  const bursarFees = await get("/fees", bursar);
  check("bursar can read fees", bursarFees.status === 200 && bursarFees.body.includes("Collection rate"));

  const bursarItems = await get("/fees/items", bursar);
  check(
    "bursar can manage fee items",
    bursarItems.status === 200 && bursarItems.body.includes("Add a fee item"),
  );

  const reconciliation = await get("/fees/reconciliation", bursar);
  check(
    "M-Pesa reconciliation queue renders",
    reconciliation.status === 200 && reconciliation.body.includes("Needs review"),
    `status ${reconciliation.status}`,
  );

  // Cross-tenant probe: a second school with its own learner.
  const other = await prisma.tenant.create({
    data: { slug: "other-school", name: "Other School", currency: "KES", timezone: "Africa/Nairobi" },
  });
  const otherStudent = await prisma.student.create({
    data: {
      tenantId: other.id,
      admissionNo: "OTHER-001",
      firstName: "Hidden",
      lastName: "Learner",
      gender: "FEMALE",
      status: "active",
    },
  });

  const otherInvoice = await prisma.invoice.create({
    data: {
      tenantId: other.id,
      studentId: otherStudent.id,
      invoiceNo: "OTHER-INV-0001",
      totalCents: 100_00,
      currency: "KES",
      lines: { create: [{ description: "Hidden charge", quantity: 1, amountCents: 100_00 }] },
    },
  });

  const crossTenant = await get(`/students/${otherStudent.id}`, admin);
  check("guessed foreign student id returns 404", crossTenant.status === 404, `status ${crossTenant.status}`);

  const crossInvoice = await get(`/fees/invoices/${otherInvoice.id}`, admin);
  check("guessed foreign invoice id returns 404", crossInvoice.status === 404, `status ${crossInvoice.status}`);

  const filteredApi = await get("/api/students?q=OTHER-001", admin);
  check("search cannot reach another tenant's learner", filteredApi.status === 200 && !filteredApi.body.includes("OTHER-001"));

  await prisma.invoice.delete({ where: { id: otherInvoice.id } });
  await prisma.tenant.delete({ where: { id: other.id } });
  await prisma.session.deleteMany({ where: { tokenHash: { in: sessions.map((token) => createHash("sha256").update(token).digest("hex")) } } });

  console.log("");
  if (failures > 0) {
    console.error(`${failures} flow check(s) failed.`);
    process.exitCode = 1;
  } else {
    console.log("All authenticated and isolation checks passed.");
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
