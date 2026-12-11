import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getStudentFeeStatement } from "@/lib/repositories/fees";
import { getStudentAttendance } from "@/lib/repositories/attendance";
import { getClassTimetable } from "@/lib/repositories/timetable";
import { dateKeyToDate } from "@/lib/dates";

export async function getPortalGuardian(tenantId: string, userId: string) {
  return prisma.guardian.findFirst({
    where: { tenantId, userId },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      email: true,
      phone: true,
      address: true,
      smsOptOut: true,
      whatsappOptOut: true,
      messagingUpdatedAt: true,
    },
  });
}

/**
 * Every child is resolved through the guardian's own links, so a forged student
 * id can never appear here.
 */
export async function listPortalChildren(tenantId: string, guardianId: string) {
  const links = await prisma.studentGuardian.findMany({
    where: { guardianId, student: { tenantId } },
    select: {
      relationship: true,
      isPrimary: true,
      student: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          admissionNo: true,
          status: true,
          schoolClass: { select: { name: true } },
          campus: { select: { name: true } },
          invoices: {
            where: { status: { not: "VOID" } },
            select: {
              invoiceNo: true,
              totalCents: true,
              paidCents: true,
              status: true,
              dueDate: true,
            },
          },
        },
      },
    },
  });

  const children = links.map((link) => {
    const invoicedCents = link.student.invoices.reduce((sum, invoice) => sum + invoice.totalCents, 0);
    const paidCents = link.student.invoices.reduce((sum, invoice) => sum + invoice.paidCents, 0);
    const openInvoices = link.student.invoices.filter(
      (invoice) =>
        (invoice.status === "ISSUED" || invoice.status === "PARTIAL") &&
        invoice.totalCents > invoice.paidCents,
    );
    const nextDue = openInvoices
      .map((invoice) => invoice.dueDate)
      .filter((date): date is Date => !!date)
      .sort((a, b) => a.getTime() - b.getTime())[0];

    return {
      id: link.student.id,
      firstName: link.student.firstName,
      lastName: link.student.lastName,
      admissionNo: link.student.admissionNo,
      status: link.student.status,
      className: link.student.schoolClass?.name ?? null,
      campusName: link.student.campus?.name ?? null,
      relationship: link.relationship,
      isPrimary: link.isPrimary,
      invoicedCents,
      paidCents,
      balanceCents: Math.max(0, invoicedCents - paidCents),
      openInvoiceCount: openInvoices.length,
      nextDueDate: nextDue ?? null,
    };
  });

  return children.sort((a, b) =>
    `${a.lastName} ${a.firstName}`.localeCompare(`${b.lastName} ${b.firstName}`),
  );
}

export async function getPortalChild(tenantId: string, guardianId: string, studentId: string) {
  const link = await prisma.studentGuardian.findFirst({
    where: { guardianId, studentId, student: { tenantId } },
    select: {
      relationship: true,
      isPrimary: true,
      student: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          admissionNo: true,
          status: true,
          admissionDate: true,
          schoolClass: { select: { name: true } },
          campus: { select: { name: true } },
          academicYear: { select: { name: true } },
        },
      },
    },
  });
  if (!link) return null;

  const statement = await getStudentFeeStatement(tenantId, studentId);
  if (!statement) return null;

  return { student: link.student, relationship: link.relationship, statement };
}

/**
 * Attendance is resolved through the same guardian link as fees, so a forged
 * learner id returns null before any attendance row is read.
 */
export async function getPortalChildAttendance(
  tenantId: string,
  guardianId: string,
  studentId: string,
  take = 14,
) {
  const link = await prisma.studentGuardian.findFirst({
    where: { guardianId, studentId, student: { tenantId } },
    select: { studentId: true },
  });
  if (!link) return null;

  return getStudentAttendance(tenantId, studentId, take);
}

/**
 * The learner's class timetable is resolved through the same guardian link as
 * fees and attendance, so a forged learner id returns null first.
 */
export async function getPortalChildTimetable(
  tenantId: string,
  guardianId: string,
  studentId: string,
) {
  const link = await prisma.studentGuardian.findFirst({
    where: { guardianId, studentId, student: { tenantId } },
    select: { student: { select: { schoolClass: { select: { id: true } } } } },
  });
  if (!link) return null;

  const schoolClassId = link.student.schoolClass?.id;
  if (!schoolClassId) return { schoolClass: null, academicYear: null, slots: [] };

  const academicYear =
    (await prisma.academicYear.findFirst({
      where: { tenantId, isCurrent: true },
      select: { id: true, name: true, isCurrent: true },
    })) ??
    (await prisma.academicYear.findFirst({
      where: { tenantId },
      orderBy: { startDate: "desc" },
      select: { id: true, name: true, isCurrent: true },
    }));
  if (!academicYear) return { schoolClass: null, academicYear: null, slots: [] };

  return getClassTimetable(tenantId, schoolClassId, academicYear.id);
}

export async function getPortalAttendanceForDate(
  tenantId: string,
  guardianId: string,
  dateKey: string,
) {
  const links = await prisma.studentGuardian.findMany({
    where: { guardianId, student: { tenantId } },
    select: { studentId: true },
  });
  const studentIds = links.map((link) => link.studentId);
  if (studentIds.length === 0) return {} as Record<string, string>;

  const rows = await prisma.attendance.findMany({
    where: { tenantId, studentId: { in: studentIds }, date: dateKeyToDate(dateKey) },
    select: { studentId: true, status: true },
  });
  return Object.fromEntries(rows.map((row) => [row.studentId, row.status]));
}

async function portalAudience(tenantId: string, guardianId: string) {
  const links = await prisma.studentGuardian.findMany({
    where: { guardianId, student: { tenantId } },
    select: { student: { select: { id: true, schoolClassId: true } } },
  });

  return {
    studentIds: [...new Set(links.map((link) => link.student.id))],
    classIds: [
      ...new Set(
        links
          .map((link) => link.student.schoolClassId)
          .filter((id): id is string => !!id),
      ),
    ],
  };
}

function audienceFilters(studentIds: string[], classIds: string[]): Prisma.MessageWhereInput[] {
  const filters: Prisma.MessageWhereInput[] = [{ audience: "ALL" }];
  if (classIds.length > 0) {
    filters.push({ audience: "CLASS", schoolClassId: { in: classIds } });
  }
  if (studentIds.length > 0) {
    filters.push({ audience: "STUDENT", studentId: { in: studentIds } });
  }
  return filters;
}

export async function listPortalMessages(
  tenantId: string,
  guardianId: string,
  userId: string,
  take = 50,
) {
  const { studentIds, classIds } = await portalAudience(tenantId, guardianId);

  const rows = await prisma.message.findMany({
    where: {
      tenantId,
      status: "APPROVED",
      OR: audienceFilters(studentIds, classIds),
    },
    orderBy: [{ approvedAt: "desc" }, { createdAt: "desc" }],
    take,
    select: {
      id: true,
      title: true,
      body: true,
      audience: true,
      approvedAt: true,
      createdAt: true,
      author: { select: { firstName: true, lastName: true } },
      reads: { where: { userId }, select: { id: true } },
    },
  });

  return rows.map(({ reads, ...row }) => ({
    ...row,
    preview: row.body.length > 160 ? `${row.body.slice(0, 157)}…` : row.body,
    read: reads.length > 0,
  }));
}

export async function getPortalMessage(
  tenantId: string,
  guardianId: string,
  userId: string,
  messageId: string,
) {
  const { studentIds, classIds } = await portalAudience(tenantId, guardianId);

  const message = await prisma.message.findFirst({
    where: {
      id: messageId,
      tenantId,
      status: "APPROVED",
      OR: audienceFilters(studentIds, classIds),
    },
    select: {
      id: true,
      title: true,
      body: true,
      audience: true,
      approvedAt: true,
      createdAt: true,
      author: { select: { firstName: true, lastName: true } },
      reads: { where: { userId }, select: { id: true } },
    },
  });
  if (!message) return null;

  const { reads, ...rest } = message;
  return { ...rest, read: reads.length > 0 };
}

export async function markPortalMessageRead(
  tenantId: string,
  guardianId: string,
  userId: string,
  messageId: string,
): Promise<boolean> {
  const message = await getPortalMessage(tenantId, guardianId, userId, messageId);
  if (!message) return false;

  await prisma.messageRead.upsert({
    where: { messageId_userId: { messageId, userId } },
    update: {},
    create: { tenantId, messageId, userId },
  });
  return true;
}

export async function countUnreadPortalMessages(
  tenantId: string,
  guardianId: string,
  userId: string,
) {
  const { studentIds, classIds } = await portalAudience(tenantId, guardianId);
  return prisma.message.count({
    where: {
      tenantId,
      status: "APPROVED",
      OR: audienceFilters(studentIds, classIds),
      reads: { none: { userId } },
    },
  });
}

/** Staff view of portal access for one guardian, including recent invites. */
export async function getGuardianWithAccess(tenantId: string, guardianId: string) {
  return prisma.guardian.findFirst({
    where: { id: guardianId, tenantId },
    include: {
      user: { select: { id: true, email: true, status: true, createdAt: true } },
      students: {
        select: {
          relationship: true,
          isPrimary: true,
          student: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              admissionNo: true,
              status: true,
              schoolClass: { select: { name: true } },
            },
          },
        },
      },
      invites: {
        orderBy: { createdAt: "desc" },
        take: 3,
        select: {
          id: true,
          email: true,
          createdAt: true,
          expiresAt: true,
          acceptedAt: true,
          revokedAt: true,
        },
      },
    },
  });
}
