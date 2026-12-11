import { prisma } from "@/lib/db";

export async function listReferenceData(tenantId: string) {
  const [campuses, classes, academicYears] = await Promise.all([
    prisma.campus.findMany({ where: { tenantId }, orderBy: { name: "asc" } }),
    prisma.schoolClass.findMany({ where: { tenantId }, orderBy: { name: "asc" } }),
    prisma.academicYear.findMany({ where: { tenantId }, orderBy: { startDate: "desc" } }),
  ]);
  return { campuses, classes, academicYears };
}

export async function getDashboardStats(tenantId: string) {
  const [students, activeStudents, guardians, staff, recentStudents, recentAudit] =
    await Promise.all([
      prisma.student.count({ where: { tenantId } }),
      prisma.student.count({ where: { tenantId, status: "active" } }),
      prisma.guardian.count({ where: { tenantId } }),
      prisma.membership.count({ where: { tenantId } }),
      prisma.student.findMany({
        where: { tenantId },
        orderBy: { createdAt: "desc" },
        take: 5,
        select: {
          id: true,
          firstName: true,
          lastName: true,
          admissionNo: true,
          createdAt: true,
          schoolClass: { select: { name: true } },
        },
      }),
      prisma.auditLog.findMany({
        where: { tenantId },
        orderBy: { createdAt: "desc" },
        take: 8,
        select: {
          id: true,
          action: true,
          summary: true,
          createdAt: true,
          actor: { select: { firstName: true, lastName: true } },
        },
      }),
    ]);

  const byStatus = await prisma.student.groupBy({
    by: ["status"],
    where: { tenantId },
    _count: { _all: true },
  });

  return {
    students,
    activeStudents,
    guardians,
    staff,
    recentStudents,
    recentAudit,
    byStatus: byStatus.map((row) => ({ status: row.status, count: row._count._all })),
  };
}

export async function listAudit(tenantId: string, take = 100) {
  return prisma.auditLog.findMany({
    where: { tenantId },
    orderBy: { createdAt: "desc" },
    take,
    include: { actor: { select: { firstName: true, lastName: true, email: true } } },
  });
}

export async function countActiveSessions(tenantId: string) {
  return prisma.session.count({ where: { tenantId, expiresAt: { gt: new Date() } } });
}
