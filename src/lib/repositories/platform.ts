import { prisma } from "@/lib/db";
import { hashPassword, passwordProblems } from "@/lib/password";
import { SCHOOL_FEATURES, type SchoolFeature } from "@/lib/features";

export type CreateSchoolInput = {
  name: string;
  slug: string;
  motto?: string;
  country: string;
  currency: string;
  timezone: string;
  schoolCategory: "PUBLIC" | "PRIVATE";
  campusName?: string;
  academicYearName?: string;
  academicYearStart?: Date;
  academicYearEnd?: Date;
  adminEmail: string;
  adminPassword: string;
  adminFirstName: string;
  adminLastName: string;
};

export async function listSchools() {
  const [schools, tenantFeatures] = await Promise.all([
    prisma.tenant.findMany({
      orderBy: { name: "asc" },
      include: {
        _count: { select: { students: true, memberships: true } },
      },
    }),
    prisma.tenantFeature.findMany({
      orderBy: [{ tenantId: "asc" }, { feature: "asc" }],
    }),
  ]);
  const featuresByTenant = new Map<string, Record<SchoolFeature, boolean>>();
  for (const school of schools) {
    const disabled = new Set(
      tenantFeatures
        .filter((item) => item.tenantId === school.id && !item.enabled)
        .map((item) => item.feature as SchoolFeature),
    );
    featuresByTenant.set(
      school.id,
      Object.fromEntries(
        SCHOOL_FEATURES.map((feature) => [feature, !disabled.has(feature)]),
      ) as Record<SchoolFeature, boolean>,
    );
  }
  return schools.map((school) => ({
    ...school,
    features: featuresByTenant.get(school.id) ?? Object.fromEntries(
      SCHOOL_FEATURES.map((feature) => [feature, true]),
    ) as Record<SchoolFeature, boolean>,
  }));
}

export async function getSchoolFeatures(tenantId: string): Promise<Record<SchoolFeature, boolean>> {
  const rows = await prisma.tenantFeature.findMany({
    where: { tenantId },
    select: { feature: true, enabled: true },
  });
  const enabled = new Map(rows.map((row) => [row.feature as SchoolFeature, row.enabled]));
  return Object.fromEntries(
    SCHOOL_FEATURES.map((feature) => [feature, enabled.get(feature) ?? true]),
  ) as Record<SchoolFeature, boolean>;
}

export async function createSchool(input: CreateSchoolInput) {
  const slug = input.slug.trim().toLowerCase();
  const existing = await prisma.tenant.findUnique({ where: { slug }, select: { id: true } });
  if (existing) throw new Error("A school with this subdomain slug already exists.");

  const email = input.adminEmail.trim().toLowerCase();
  const problems = passwordProblems(input.adminPassword, email);
  if (problems.length > 0) throw new Error(problems[0]);

  const passwordHash = await hashPassword(input.adminPassword);
  return prisma.$transaction(async (tx) => {
    const tenant = await tx.tenant.create({
      data: {
        slug,
        name: input.name,
        motto: input.motto || null,
        country: input.country,
        currency: input.currency,
        timezone: input.timezone,
        schoolCategory: input.schoolCategory,
        status: "active",
      },
    });

    await tx.tenantFeature.createMany({
      data: SCHOOL_FEATURES.map((feature) => ({
        tenantId: tenant.id,
        feature,
        enabled: true,
      })),
    });

    if (input.campusName?.trim()) {
      await tx.campus.create({
        data: {
          tenantId: tenant.id,
          name: input.campusName.trim(),
          isMain: true,
        },
      });
    }

    if (input.academicYearName?.trim() && input.academicYearStart && input.academicYearEnd) {
      await tx.academicYear.create({
        data: {
          tenantId: tenant.id,
          name: input.academicYearName.trim(),
          startDate: input.academicYearStart,
          endDate: input.academicYearEnd,
          isCurrent: true,
        },
      });
    }

    const existingUser = await tx.user.findUnique({ where: { email }, select: { id: true } });
    if (existingUser) {
      await tx.membership.upsert({
        where: { userId_tenantId: { userId: existingUser.id, tenantId: tenant.id } },
        update: { role: "TENANT_ADMIN" },
        create: { userId: existingUser.id, tenantId: tenant.id, role: "TENANT_ADMIN" },
      });
    } else {
      await tx.user.create({
        data: {
          email,
          passwordHash,
          firstName: input.adminFirstName,
          lastName: input.adminLastName,
          status: "active",
          memberships: {
            create: { tenantId: tenant.id, role: "TENANT_ADMIN" },
          },
        },
      });
    }
    return tenant;
  });
}

export async function setSchoolStatus(tenantId: string, status: "active" | "suspended") {
  const result = await prisma.tenant.updateMany({
    where: { id: tenantId },
    data: { status },
  });
  if (result.count === 0) throw new Error("School not found.");
  if (status === "suspended") {
    await prisma.session.deleteMany({ where: { tenantId } });
  }
  return prisma.tenant.findUniqueOrThrow({ where: { id: tenantId } });
}

export async function setSchoolFeature(
  tenantId: string,
  feature: SchoolFeature,
  enabled: boolean,
) {
  const tenant = await prisma.tenant.findUnique({ where: { id: tenantId }, select: { id: true } });
  if (!tenant) throw new Error("School not found.");
  if (!(SCHOOL_FEATURES as readonly string[]).includes(feature)) {
    throw new Error("Unknown school feature.");
  }
  await prisma.tenantFeature.upsert({
    where: { tenantId_feature: { tenantId, feature } },
    update: { enabled },
    create: { tenantId, feature, enabled },
  });
  return { tenantId, feature, enabled };
}
