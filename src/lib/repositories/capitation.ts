import { prisma } from "@/lib/db";
import {
  CAPITATION_LEVELS,
  CAPITATION_LEVEL_LABELS,
  isCapitationLevel,
  isCapitationTerm,
  normaliseCapitationLevel,
  type CapitationLevel,
} from "@/lib/capitation";
import { dateKeyToDate, todayKey } from "@/lib/dates";
import type {
  CapitationDisbursementInput,
  CapitationRateInput,
} from "@/lib/validators";

function publicTenantOrThrow(tenant: { schoolCategory: string; currency: string; timezone: string }) {
  if (tenant.schoolCategory !== "PUBLIC") {
    throw new Error("Capitation is only available for public schools.");
  }
  return tenant;
}

export async function listCapitationYears(tenantId: string) {
  return prisma.academicYear.findMany({
    where: { tenantId },
    orderBy: { startDate: "desc" },
    select: { id: true, name: true, isCurrent: true },
  });
}

export async function getCapitationOverview(tenantId: string, requestedYearId?: string) {
  const [tenant, years, rates, disbursements] = await Promise.all([
    prisma.tenant.findUniqueOrThrow({
      where: { id: tenantId },
      select: { schoolCategory: true, currency: true, timezone: true },
    }),
    listCapitationYears(tenantId),
    prisma.capitationRate.findMany({
      where: { tenantId },
      include: { academicYear: { select: { name: true } } },
    }),
    prisma.capitationDisbursement.findMany({
      where: { tenantId },
      orderBy: [{ receivedAt: "desc" }, { reference: "desc" }],
      include: {
        academicYear: { select: { name: true } },
        recordedBy: { select: { firstName: true, lastName: true } },
      },
    }),
  ]);

  const year =
    years.find((candidate) => candidate.id === requestedYearId) ??
    years.find((candidate) => candidate.isCurrent) ??
    years[0] ??
    null;

  const students = await prisma.student.findMany({
    where: {
      tenantId,
      status: "active",
      ...(year ? { OR: [{ academicYearId: year.id }, { academicYearId: null }] } : {}),
    },
    select: {
      schoolClass: { select: { level: true } },
      academicYearId: true,
    },
  });

  const byLevel = new Map<CapitationLevel, number>();
  let unclassifiedLearners = 0;
  for (const student of students) {
    const level = normaliseCapitationLevel(student.schoolClass?.level ?? null);
    if (!level) {
      unclassifiedLearners += 1;
      continue;
    }
    byLevel.set(level, (byLevel.get(level) ?? 0) + 1);
  }

  const yearRates = year ? rates.filter((rate) => rate.academicYearId === year.id) : [];
  const yearDisbursements = year
    ? disbursements.filter((row) => row.academicYearId === year.id)
    : [];

  const levels = CAPITATION_LEVELS.map((level) => {
    const learners = byLevel.get(level) ?? 0;
    const rate = yearRates.find((item) => item.level === level);
    const rows = yearDisbursements.filter((row) => row.level === level);
    const rateCents = rate?.active ? rate.amountCentsPerLearner : 0;
    const expectedCents = learners * rateCents;
    const receivedCents = rows.reduce((sum, row) => sum + row.amountCents, 0);
    return {
      level,
      label: CAPITATION_LEVEL_LABELS[level],
      learners,
      rateCents,
      rateId: rate?.id ?? null,
      rateActive: rate?.active ?? false,
      expectedCents,
      receivedCents,
      varianceCents: expectedCents - receivedCents,
      disbursementCount: rows.length,
    };
  });

  const totals = levels.reduce(
    (sum, row) => ({
      learners: sum.learners + row.learners,
      expectedCents: sum.expectedCents + row.expectedCents,
      receivedCents: sum.receivedCents + row.receivedCents,
      varianceCents: sum.varianceCents + row.varianceCents,
      disbursementCount: sum.disbursementCount + row.disbursementCount,
    }),
    { learners: 0, expectedCents: 0, receivedCents: 0, varianceCents: 0, disbursementCount: 0 },
  );

  const unassignedYearLearners = year
    ? students.filter((student) => student.academicYearId === null).length
    : 0;

  const warnings: string[] = [];
  if (unclassifiedLearners > 0) {
    warnings.push(
      `${unclassifiedLearners} active learner${unclassifiedLearners === 1 ? "" : "s"} could not be placed in PP, Primary, JSS or Secondary. Assign a recognised class level to include them.`,
    );
  }
  if (unassignedYearLearners > 0) {
    warnings.push(
      `${unassignedYearLearners} active learner${unassignedYearLearners === 1 ? " has" : "s have"} no academic year; they are included in this year's expected capitation.`,
    );
  }
  if (!year) warnings.push("Create an academic year before setting capitation rates.");
  else if (levels.some((row) => row.learners > 0 && !row.rateActive)) {
    warnings.push("Some levels have learners but no active rate for this year.");
  }

  return {
    tenant,
    years,
    year,
    isPublic: tenant.schoolCategory === "PUBLIC",
    currency: tenant.currency,
    levels,
    totals,
    unclassifiedLearners,
    warnings,
    rates: yearRates.sort((a, b) => a.level.localeCompare(b.level)),
    disbursements: yearDisbursements,
  };
}

export async function saveCapitationRate(
  tenantId: string,
  actorUserId: string,
  input: CapitationRateInput,
) {
  const tenant = await prisma.tenant.findUniqueOrThrow({
    where: { id: tenantId },
    select: { schoolCategory: true, currency: true, timezone: true },
  });
  publicTenantOrThrow(tenant);
  if (!isCapitationLevel(input.level)) throw new Error("Unknown school level.");

  const academicYear = await prisma.academicYear.findFirst({
    where: { id: input.academicYearId, tenantId },
    select: { id: true, name: true },
  });
  if (!academicYear) throw new Error("Academic year not found.");

  const existing = await prisma.capitationRate.findUnique({
    where: {
      tenantId_academicYearId_level: {
        tenantId,
        academicYearId: academicYear.id,
        level: input.level,
      },
    },
    select: { id: true, amountCentsPerLearner: true },
  });

  const rate = await prisma.capitationRate.upsert({
    where: {
      tenantId_academicYearId_level: {
        tenantId,
        academicYearId: academicYear.id,
        level: input.level,
      },
    },
    create: {
      tenantId,
      academicYearId: academicYear.id,
      level: input.level,
      amountCentsPerLearner: input.amount,
      currency: tenant.currency,
      notes: input.notes ?? null,
      createdByUserId: actorUserId,
    },
    update: {
      amountCentsPerLearner: input.amount,
      currency: tenant.currency,
      notes: input.notes ?? null,
      active: true,
    },
  });

  return {
    rate,
    academicYearName: academicYear.name,
    levelLabel: CAPITATION_LEVEL_LABELS[input.level],
    previousCents: existing?.amountCentsPerLearner ?? null,
  };
}

export async function recordCapitationDisbursement(
  tenantId: string,
  actorUserId: string,
  input: CapitationDisbursementInput,
) {
  const tenant = await prisma.tenant.findUniqueOrThrow({
    where: { id: tenantId },
    select: { schoolCategory: true, currency: true, timezone: true },
  });
  publicTenantOrThrow(tenant);
  if (!isCapitationLevel(input.level)) throw new Error("Unknown school level.");
  if (input.term && !isCapitationTerm(input.term)) throw new Error("Unknown term.");

  const today = todayKey(tenant.timezone);
  if (input.receivedAt > today) {
    throw new Error("A disbursement date cannot be in the future.");
  }
  if (input.amount <= 0) throw new Error("Amount must be greater than zero.");

  const academicYear = await prisma.academicYear.findFirst({
    where: { id: input.academicYearId, tenantId },
    select: { id: true, name: true },
  });
  if (!academicYear) throw new Error("Academic year not found.");

  const duplicate = await prisma.capitationDisbursement.findFirst({
    where: { tenantId, reference: input.reference },
    select: { id: true },
  });
  if (duplicate) throw new Error("A disbursement with that reference already exists.");

  let disbursement;
  try {
    disbursement = await prisma.capitationDisbursement.create({
      data: {
        tenantId,
        academicYearId: academicYear.id,
        level: input.level,
        term: input.term ?? null,
        amountCents: input.amount,
        currency: tenant.currency,
        reference: input.reference,
        receivedAt: dateKeyToDate(input.receivedAt),
        notes: input.notes ?? null,
        recordedByUserId: actorUserId,
      },
      include: {
        academicYear: { select: { name: true } },
        recordedBy: { select: { firstName: true, lastName: true } },
      },
    });
  } catch (error) {
    if ((error as { code?: string }).code === "P2002") {
      throw new Error("A disbursement with that reference already exists.");
    }
    throw error;
  }

  return { disbursement, academicYearName: academicYear.name };
}

export async function setSchoolCategory(
  tenantId: string,
  schoolCategory: "PUBLIC" | "PRIVATE",
) {
  const before = await prisma.tenant.findUniqueOrThrow({
    where: { id: tenantId },
    select: { schoolCategory: true },
  });
  if (before.schoolCategory === schoolCategory) return { changed: false, before: before.schoolCategory };

  await prisma.tenant.update({
    where: { id: tenantId },
    data: { schoolCategory },
  });
  return { changed: true, before: before.schoolCategory };
}
