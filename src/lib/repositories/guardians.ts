import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import type { GuardianInput } from "@/lib/validators";

export async function listGuardians(tenantId: string, q = "") {
  const term = q.trim();
  const where: Prisma.GuardianWhereInput = {
    tenantId,
    ...(term
      ? {
          OR: [
            { firstName: { contains: term } },
            { lastName: { contains: term } },
            { phone: { contains: term } },
            { email: { contains: term } },
          ],
        }
      : {}),
  };

  return prisma.guardian.findMany({
    where,
    orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
    take: 100,
    include: {
      students: {
        select: {
          relationship: true,
          isPrimary: true,
          student: { select: { id: true, firstName: true, lastName: true, admissionNo: true } },
        },
      },
    },
  });
}

export async function getGuardian(tenantId: string, id: string) {
  return prisma.guardian.findFirst({
    where: { id, tenantId },
    include: { students: { include: { student: true } } },
  });
}

export async function updateGuardianMessagingPreferences(
  tenantId: string,
  guardianId: string,
  input: { smsOptOut: boolean; whatsappOptOut: boolean },
) {
  const result = await prisma.guardian.updateMany({
    where: { id: guardianId, tenantId },
    data: {
      smsOptOut: input.smsOptOut,
      whatsappOptOut: input.whatsappOptOut,
      messagingUpdatedAt: new Date(),
    },
  });
  if (result.count === 0) throw new Error("Guardian not found.");
}

export async function createGuardian(tenantId: string, input: GuardianInput) {
  const duplicate = await prisma.guardian.findUnique({
    where: { tenantId_phone: { tenantId, phone: input.phone } },
    select: { id: true },
  });
  if (duplicate) throw new Error("A guardian with that phone number already exists.");

  return prisma.guardian.create({
    data: {
      tenantId,
      firstName: input.firstName,
      lastName: input.lastName,
      phone: input.phone,
      email: input.email ?? null,
      nationalId: input.nationalId ?? null,
      address: input.address ?? null,
      occupation: input.occupation ?? null,
    },
  });
}

export async function updateGuardian(tenantId: string, id: string, input: GuardianInput) {
  const result = await prisma.guardian.updateMany({
    where: { id, tenantId },
    data: {
      firstName: input.firstName,
      lastName: input.lastName,
      phone: input.phone,
      email: input.email ?? null,
      nationalId: input.nationalId ?? null,
      address: input.address ?? null,
      occupation: input.occupation ?? null,
    },
  });
  if (result.count === 0) throw new Error("Guardian not found.");
  return getGuardian(tenantId, id);
}

export type LinkResult = { ok: true } | { ok: false; error: string };

export async function linkGuardian(
  tenantId: string,
  input: { studentId: string; guardianId: string; relationship: string; isPrimary: boolean },
): Promise<LinkResult> {
  // Both sides are checked against the tenant before the join row is written.
  const [student, guardian] = await Promise.all([
    prisma.student.findFirst({ where: { id: input.studentId, tenantId }, select: { id: true } }),
    prisma.guardian.findFirst({ where: { id: input.guardianId, tenantId }, select: { id: true } }),
  ]);
  if (!student) return { ok: false, error: "Student not found." };
  if (!guardian) return { ok: false, error: "Guardian not found." };

  await prisma.$transaction(async (tx) => {
    if (input.isPrimary) {
      await tx.studentGuardian.updateMany({
        where: { studentId: input.studentId, isPrimary: true },
        data: { isPrimary: false },
      });
    }
    await tx.studentGuardian.upsert({
      where: {
        studentId_guardianId: { studentId: input.studentId, guardianId: input.guardianId },
      },
      update: { relationship: input.relationship, isPrimary: input.isPrimary },
      create: {
        studentId: input.studentId,
        guardianId: input.guardianId,
        relationship: input.relationship,
        isPrimary: input.isPrimary,
      },
    });
  });

  return { ok: true };
}

export async function unlinkGuardian(tenantId: string, studentId: string, guardianId: string) {
  const student = await prisma.student.findFirst({
    where: { id: studentId, tenantId },
    select: { id: true },
  });
  if (!student) throw new Error("Student not found.");

  await prisma.studentGuardian.deleteMany({ where: { studentId, guardianId } });
}
