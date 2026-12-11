import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import type { StudentInput } from "@/lib/validators";

export const PAGE_SIZE = 20;

export type StudentListRow = {
  id: string;
  admissionNo: string;
  firstName: string;
  lastName: string;
  gender: string;
  status: string;
  schoolClass: { name: string } | null;
  _count: { guardians: number };
};

export async function listStudents(
  tenantId: string,
  options: { q?: string; page?: number } = {},
): Promise<{ rows: StudentListRow[]; total: number; page: number; pages: number }> {
  const page = Math.max(1, options.page ?? 1);
  const q = (options.q ?? "").trim();

  const where: Prisma.StudentWhereInput = {
    tenantId,
    ...(q
      ? {
          OR: [
            { firstName: { contains: q } },
            { lastName: { contains: q } },
            { admissionNo: { contains: q } },
            { guardians: { some: { guardian: { lastName: { contains: q } } } } },
          ],
        }
      : {}),
  };

  const [total, rows] = await Promise.all([
    prisma.student.count({ where }),
    prisma.student.findMany({
      where,
      orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        admissionNo: true,
        firstName: true,
        lastName: true,
        gender: true,
        status: true,
        schoolClass: { select: { name: true } },
        _count: { select: { guardians: true } },
      },
    }),
  ]);

  return { rows, total, page, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)) };
}

/** Tenant id is part of the lookup, so a guessed student id cannot cross tenants. */
export async function getStudent(tenantId: string, id: string) {
  return prisma.student.findFirst({
    where: { id, tenantId },
    include: {
      campus: true,
      schoolClass: true,
      academicYear: true,
      guardians: {
        orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }],
        include: { guardian: true },
      },
    },
  });
}

export async function createStudent(tenantId: string, input: StudentInput) {
  const duplicate = await prisma.student.findUnique({
    where: { tenantId_admissionNo: { tenantId, admissionNo: input.admissionNo } },
    select: { id: true },
  });
  if (duplicate) throw new Error(`Admission number ${input.admissionNo} already exists.`);

  await assertReferencesBelongToTenant(tenantId, input);

  return prisma.student.create({
    data: {
      tenantId,
      admissionNo: input.admissionNo,
      firstName: input.firstName,
      middleName: input.middleName ?? null,
      lastName: input.lastName,
      gender: input.gender,
      dateOfBirth: input.dateOfBirth,
      status: input.status,
      campusId: input.campusId ?? null,
      schoolClassId: input.schoolClassId ?? null,
      academicYearId: input.academicYearId ?? null,
      notes: input.notes ?? null,
    },
  });
}

export async function updateStudent(tenantId: string, id: string, input: StudentInput) {
  await assertReferencesBelongToTenant(tenantId, input);

  const result = await prisma.student.updateMany({
    where: { id, tenantId },
    data: {
      admissionNo: input.admissionNo,
      firstName: input.firstName,
      middleName: input.middleName ?? null,
      lastName: input.lastName,
      gender: input.gender,
      dateOfBirth: input.dateOfBirth,
      status: input.status,
      campusId: input.campusId ?? null,
      schoolClassId: input.schoolClassId ?? null,
      academicYearId: input.academicYearId ?? null,
      notes: input.notes ?? null,
    },
  });

  if (result.count === 0) throw new Error("Student not found.");
  return getStudent(tenantId, id);
}

async function assertReferencesBelongToTenant(tenantId: string, input: StudentInput) {
  if (input.campusId) {
    const campus = await prisma.campus.findFirst({
      where: { id: input.campusId, tenantId },
      select: { id: true },
    });
    if (!campus) throw new Error("Campus not found.");
  }
  if (input.schoolClassId) {
    const schoolClass = await prisma.schoolClass.findFirst({
      where: { id: input.schoolClassId, tenantId },
      select: { id: true },
    });
    if (!schoolClass) throw new Error("Class not found.");
  }
  if (input.academicYearId) {
    const year = await prisma.academicYear.findFirst({
      where: { id: input.academicYearId, tenantId },
      select: { id: true },
    });
    if (!year) throw new Error("Academic year not found.");
  }
}
