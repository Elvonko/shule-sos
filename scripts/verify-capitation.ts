import { PrismaClient } from "@prisma/client";
import { createHash, randomBytes } from "node:crypto";
import { addDaysToKey, todayKey } from "@/lib/dates";
import { normaliseCapitationLevel, type CapitationLevel } from "@/lib/capitation";
import {
  getCapitationOverview,
  recordCapitationDisbursement,
  saveCapitationRate,
  setSchoolCategory,
} from "@/lib/repositories/capitation";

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
      userAgent: "verify-capitation",
    },
  });
  return { token, userId: user.id };
}

async function get(path: string, token?: string) {
  const response = await fetch(`${base}${path}`, {
    headers: token ? { cookie: `sid=${token}` } : {},
    redirect: "manual",
    signal: AbortSignal.timeout(120_000),
  });
  return {
    status: response.status,
    location: response.headers.get("location"),
    body: await response.text(),
  };
}

async function main() {
  const tenant = await prisma.tenant.findUniqueOrThrow({ where: { slug: "kianda" } });
  const admin = await sessionFor("admin@kianda.ac.ke", tenant.id);
  const bursar = await sessionFor("bursar@kianda.ac.ke", tenant.id);
  const teacher = await sessionFor("teacher@kianda.ac.ke", tenant.id);
  const parent = await sessionFor("grace.wanjiru@example.com", tenant.id);
  const tokens = [admin.token, bursar.token, teacher.token, parent.token];

  // Capitation must never touch parent fee balances.
  const invoicesBefore = await prisma.invoice.findMany({
    where: { tenantId: tenant.id },
    select: { id: true, paidCents: true },
  });
  const paymentsBefore = await prisma.payment.count({ where: { tenantId: tenant.id } });
  const invoicePaidBefore = invoicesBefore.reduce((sum, row) => sum + row.paidCents, 0);

  // ---- Expected vs received report --------------------------------------
  const overview = await getCapitationOverview(tenant.id);
  check("capitation resolves the current academic year", !!overview.year);
  check(
    "public schools can see capitation",
    overview.isPublic && tenant.schoolCategory === "PUBLIC",
    tenant.schoolCategory,
  );

  const activeStudents = await prisma.student.findMany({
    where: {
      tenantId: tenant.id,
      status: "active",
      ...(overview.year
        ? { OR: [{ academicYearId: overview.year.id }, { academicYearId: null }] }
        : {}),
    },
    select: { schoolClass: { select: { level: true } } },
  });
  const liveByLevel = new Map<CapitationLevel, number>();
  for (const student of activeStudents) {
    const level = normaliseCapitationLevel(student.schoolClass?.level ?? null);
    if (level) liveByLevel.set(level, (liveByLevel.get(level) ?? 0) + 1);
  }
  check(
    "report counts eligible learners per level",
    overview.levels.every((row) => row.learners === (liveByLevel.get(row.level) ?? 0)),
    JSON.stringify(overview.levels.map((row) => [row.level, row.learners])),
  );

  const expectedRecomputed = overview.levels.reduce(
    (sum, row) => sum + row.learners * row.rateCents,
    0,
  );
  check(
    "expected capitation = learners × configured rate",
    overview.totals.expectedCents === expectedRecomputed,
    `overview ${overview.totals.expectedCents} vs ${expectedRecomputed}`,
  );

  const receivedRecomputed = overview.disbursements.reduce((sum, row) => sum + row.amountCents, 0);
  check(
    "received capitation sums recorded disbursements",
    overview.totals.receivedCents === receivedRecomputed,
    `overview ${overview.totals.receivedCents} vs ${receivedRecomputed}`,
  );
  check(
    "variance is expected minus received",
    overview.totals.varianceCents === overview.totals.expectedCents - overview.totals.receivedCents,
  );
  check(
    "seeded rates cover every learner level",
    overview.levels.filter((row) => row.learners > 0).every((row) => row.rateActive),
    JSON.stringify(overview.levels.map((row) => [row.level, row.rateActive])),
  );

  // ---- Rate setup ------------------------------------------------------
  const stamp = Date.now().toString(36);
  const tempYear = await prisma.academicYear.create({
    data: {
      tenantId: tenant.id,
      name: `Verify capitation ${stamp}`,
      startDate: new Date("2030-01-01T00:00:00Z"),
      endDate: new Date("2030-12-31T00:00:00Z"),
      isCurrent: false,
    },
  });

  const firstRate = await saveCapitationRate(tenant.id, admin.userId, {
    academicYearId: tempYear.id,
    level: "JSS",
    amount: 150000,
    notes: "verify",
  });
  check(
    "rate is saved for the year and level",
    firstRate.rate.amountCentsPerLearner === 150000 && firstRate.previousCents === null,
    JSON.stringify([firstRate.rate.amountCentsPerLearner, firstRate.previousCents]),
  );

  const secondRate = await saveCapitationRate(tenant.id, admin.userId, {
    academicYearId: tempYear.id,
    level: "JSS",
    amount: 160000,
  });
  check(
    "saving the same level updates the existing rate",
    secondRate.previousCents === 150000 &&
      secondRate.rate.amountCentsPerLearner === 160000 &&
      (await prisma.capitationRate.count({
        where: { tenantId: tenant.id, academicYearId: tempYear.id, level: "JSS" },
      })) === 1,
  );
  check(
    "rate carries the tenant currency",
    secondRate.rate.currency === tenant.currency,
    secondRate.rate.currency,
  );

  // ---- Disbursement entry ----------------------------------------------
  const reference = `VERIFY-CAP-${stamp}`.toUpperCase();
  const recorded = await recordCapitationDisbursement(tenant.id, admin.userId, {
    academicYearId: tempYear.id,
    level: "JSS",
    term: "TERM_2",
    amount: 300000,
    receivedAt: todayKey(tenant.timezone),
    reference,
    notes: "verify",
  });
  check(
    "disbursement stores tenant, level and amount",
    recorded.disbursement.tenantId === tenant.id &&
      recorded.disbursement.level === "JSS" &&
      recorded.disbursement.amountCents === 300000,
  );

  await expectReject(
    "duplicate disbursement references are refused",
    () =>
      recordCapitationDisbursement(tenant.id, admin.userId, {
        academicYearId: tempYear.id,
        level: "JSS",
        term: "TERM_2",
        amount: 100000,
        receivedAt: todayKey(tenant.timezone),
        reference,
      }),
    "already exists",
  );

  await expectReject(
    "future disbursement dates are refused",
    () =>
      recordCapitationDisbursement(tenant.id, admin.userId, {
        academicYearId: tempYear.id,
        level: "JSS",
        term: "TERM_3",
        amount: 100000,
        receivedAt: addDaysToKey(todayKey(tenant.timezone), 1),
        reference: `FUTURE-${stamp}`.toUpperCase(),
      }),
    "future",
  );

  // ---- Tenant isolation and school category ----------------------------
  const other = await prisma.tenant.create({
    data: {
      slug: `cap-other-${stamp}`,
      name: "Capitation Other School",
      currency: "KES",
      timezone: "Africa/Nairobi",
      schoolCategory: "PRIVATE",
    },
  });
  const otherYear = await prisma.academicYear.create({
    data: {
      tenantId: other.id,
      name: "Other 2030",
      startDate: new Date("2030-01-01T00:00:00Z"),
      endDate: new Date("2030-12-31T00:00:00Z"),
      isCurrent: true,
    },
  });

  await expectReject(
    "a year from another tenant is refused",
    () =>
      saveCapitationRate(tenant.id, admin.userId, {
        academicYearId: otherYear.id,
        level: "PRIMARY",
        amount: 100000,
      }),
    "Academic year not found",
  );

  await expectReject(
    "private schools cannot set capitation rates",
    () =>
      saveCapitationRate(other.id, admin.userId, {
        academicYearId: otherYear.id,
        level: "PRIMARY",
        amount: 100000,
      }),
    "public schools",
  );

  await expectReject(
    "private schools cannot record disbursements",
    () =>
      recordCapitationDisbursement(other.id, admin.userId, {
        academicYearId: otherYear.id,
        level: "PRIMARY",
        amount: 100000,
        receivedAt: todayKey(tenant.timezone),
        reference: `PRIVATE-${stamp}`.toUpperCase(),
      }),
    "public schools",
  );

  // Category changes are traced; no-op saves report no change.
  const categoryChange = await setSchoolCategory(other.id, "PUBLIC");
  check("school category changes are detected", categoryChange.changed && categoryChange.before === "PRIVATE");
  const categoryNoop = await setSchoolCategory(other.id, "PUBLIC");
  check("unchanged school category is a no-op", categoryNoop.changed === false);

  // ---- HTTP pages -------------------------------------------------------
  const adminPage = await get("/capitation", admin.token);
  check(
    "admin opens the capitation report",
    adminPage.status === 200 &&
      adminPage.body.includes("Expected vs received") &&
      adminPage.body.includes("Record disbursement") &&
      adminPage.body.includes("Capitation rate"),
    `status ${adminPage.status}`,
  );

  const bursarPage = await get("/capitation", bursar.token);
  check(
    "bursar can open the capitation report",
    bursarPage.status === 200 && bursarPage.body.includes("Expected vs received"),
    `status ${bursarPage.status}`,
  );

  const teacherPage = await get("/capitation", teacher.token);
  check(
    "teacher does not get capitation access",
    teacherPage.status === 200 &&
      teacherPage.body.includes("Access denied") &&
      !teacherPage.body.includes("Record disbursement"),
    `status ${teacherPage.status}`,
  );

  const parentPage = await get("/capitation", parent.token);
  check(
    "parent is redirected away from capitation",
    parentPage.status === 307 && parentPage.location === "/portal",
    `status ${parentPage.status} -> ${parentPage.location}`,
  );

  const anonymousPage = await get("/capitation");
  check("anonymous visitors are sent to login", anonymousPage.status === 307);

  // ---- Fee ledger untouched --------------------------------------------
  const invoicesAfter = await prisma.invoice.findMany({
    where: { tenantId: tenant.id },
    select: { id: true, paidCents: true },
  });
  const invoicePaidAfter = invoicesAfter.reduce((sum, row) => sum + row.paidCents, 0);
  const paymentsAfter = await prisma.payment.count({ where: { tenantId: tenant.id } });
  check(
    "capitation writes never change invoice balances",
    invoicesAfter.length === invoicesBefore.length && invoicePaidAfter === invoicePaidBefore,
    `${invoicesAfter.length}/${invoicePaidAfter} vs ${invoicesBefore.length}/${invoicePaidBefore}`,
  );
  check("capitation writes never create payments", paymentsAfter === paymentsBefore);

  // ---- Cleanup ----------------------------------------------------------
  await prisma.academicYear.delete({ where: { id: tempYear.id } });
  await prisma.tenant.delete({ where: { id: other.id } });
  await prisma.session.deleteMany({
    where: {
      tokenHash: {
        in: tokens.map((token) => createHash("sha256").update(token).digest("hex")),
      },
    },
  });

  console.log("");
  if (failures > 0) {
    console.error(`${failures} capitation check(s) failed.`);
    process.exitCode = 1;
  } else {
    console.log("All capitation checks passed.");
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
