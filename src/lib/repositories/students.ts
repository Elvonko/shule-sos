import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import type { StudentInput } from "@/lib/validators";
import { studentSchema } from "@/lib/validators";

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

export type StudentCsvImportRow = {
  admission_no: string;
  first_name: string;
  middle_name?: string;
  last_name: string;
  gender?: string;
  date_of_birth?: string;
  status?: string;
  campus?: string;
  class?: string;
  academic_year?: string;
  notes?: string;
};

export type StudentCsvImportResult = {
  imported: number;
  skipped: number;
  errors: Array<{ row: number; admissionNo: string; message: string }>;
};

export async function importStudentsFromCsv(
  tenantId: string,
  rows: StudentCsvImportRow[],
): Promise<StudentCsvImportResult> {
  const [campuses, classes, academicYears] = await Promise.all([
    prisma.campus.findMany({ where: { tenantId }, select: { id: true, name: true } }),
    prisma.schoolClass.findMany({ where: { tenantId }, select: { id: true, name: true } }),
    prisma.academicYear.findMany({ where: { tenantId }, select: { id: true, name: true } }),
  ]);
  const campusByName = new Map(campuses.map((item) => [item.name.trim().toLowerCase(), item.id]));
  const classByName = new Map(classes.map((item) => [item.name.trim().toLowerCase(), item.id]));
  const yearByName = new Map(academicYears.map((item) => [item.name.trim().toLowerCase(), item.id]));
  const seenAdmissionNumbers = new Set<string>();
  const result: StudentCsvImportResult = { imported: 0, skipped: 0, errors: [] };

  await prisma.$transaction(async (tx) => {
    for (let index = 0; index < rows.length; index += 1) {
      const row = rows[index];
      const admissionNo = (row.admission_no ?? "").trim();
      if (!admissionNo) {
        result.skipped += 1;
        result.errors.push({ row: index + 2, admissionNo: "", message: "Admission number is required." });
        continue;
      }
      const normalizedAdmissionNo = admissionNo.toUpperCase();
      if (seenAdmissionNumbers.has(normalizedAdmissionNo)) {
        result.skipped += 1;
        result.errors.push({ row: index + 2, admissionNo, message: "Duplicate admission number in this CSV." });
        continue;
      }
      seenAdmissionNumbers.add(normalizedAdmissionNo);

      const gender = (row.gender ?? "").trim().toUpperCase();
      const status = (row.status ?? "active").trim().toLowerCase();
      const campusId = resolveReference(row.campus, campusByName, campuses);
      const classId = resolveReference(row.class, classByName, classes);
      const academicYearId = resolveReference(row.academic_year, yearByName, academicYears);

      if (row.campus?.trim() && !campusId) {
        result.skipped += 1;
        result.errors.push({ row: index + 2, admissionNo, message: `Campus "${row.campus}" was not found.` });
        continue;
      }
      if (row.class?.trim() && !classId) {
        result.skipped += 1;
        result.errors.push({ row: index + 2, admissionNo, message: `Class "${row.class}" was not found.` });
        continue;
      }
      if (row.academic_year?.trim() && !academicYearId) {
        result.skipped += 1;
        result.errors.push({ row: index + 2, admissionNo, message: `Academic year "${row.academic_year}" was not found.` });
        continue;
      }

      const parsed = studentSchema.safeParse({
        admissionNo,
        firstName: (row.first_name ?? "").trim(),
        middleName: (row.middle_name ?? "").trim() || undefined,
        lastName: (row.last_name ?? "").trim(),
        gender: gender || "FEMALE",
        dateOfBirth: (row.date_of_birth ?? "").trim() || undefined,
        status: status || "active",
        campusId,
        schoolClassId: classId,
        academicYearId,
        notes: (row.notes ?? "").trim() || undefined,
      });
      if (!parsed.success) {
        result.skipped += 1;
        result.errors.push({
          row: index + 2,
          admissionNo,
          message: parsed.error.issues[0]?.message ?? "The learner row is invalid.",
        });
        continue;
      }

      const duplicate = await tx.student.findUnique({
        where: { tenantId_admissionNo: { tenantId, admissionNo: parsed.data.admissionNo } },
        select: { id: true },
      });
      if (duplicate) {
        result.skipped += 1;
        result.errors.push({ row: index + 2, admissionNo, message: "Admission number already exists." });
        continue;
      }

      await tx.student.create({
        data: {
          tenantId,
          admissionNo: parsed.data.admissionNo,
          firstName: parsed.data.firstName,
          middleName: parsed.data.middleName ?? null,
          lastName: parsed.data.lastName,
          gender: parsed.data.gender,
          dateOfBirth: parsed.data.dateOfBirth,
          status: parsed.data.status,
          campusId: parsed.data.campusId ?? null,
          schoolClassId: parsed.data.schoolClassId ?? null,
          academicYearId: parsed.data.academicYearId ?? null,
          notes: parsed.data.notes ?? null,
        },
      });
      result.imported += 1;
    }
  });

  return result;
}

function resolveReference(
  value: string | undefined,
  byName: Map<string, string>,
  references: Array<{ id: string; name: string }>,
): string | undefined {
  const trimmed = value?.trim();
  if (!trimmed) return undefined;
  if (references.some((item) => item.id === trimmed)) return trimmed;
  return byName.get(trimmed.toLowerCase());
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
