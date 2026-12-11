import { prisma } from "@/lib/db";
import {
  formatMinutes,
  parseTimeToMinutes,
  type TimetableBoardPeriod,
  type TimetableSlotView,
} from "@/lib/timetable";
import type {
  SubjectInput,
  TimetablePeriodInput,
  TimetableSlotInput,
} from "@/lib/validators";

function toBoardPeriod(period: {
  id: string;
  name: string;
  startMinute: number;
  endMinute: number;
}): TimetableBoardPeriod {
  return {
    ...period,
    startLabel: formatMinutes(period.startMinute),
    endLabel: formatMinutes(period.endMinute),
  };
}

export async function listTimetableYears(tenantId: string) {
  return prisma.academicYear.findMany({
    where: { tenantId },
    orderBy: { startDate: "desc" },
    select: { id: true, name: true, isCurrent: true },
  });
}

export async function listTimetableClasses(tenantId: string) {
  return prisma.schoolClass.findMany({
    where: { tenantId },
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });
}

export async function listTimetableSubjects(tenantId: string) {
  return prisma.subject.findMany({
    where: { tenantId },
    orderBy: { name: "asc" },
    select: { id: true, name: true, code: true },
  });
}

export async function listTimetablePeriods(tenantId: string): Promise<TimetableBoardPeriod[]> {
  const periods = await prisma.timetablePeriod.findMany({
    where: { tenantId },
    orderBy: { startMinute: "asc" },
    select: { id: true, name: true, startMinute: true, endMinute: true },
  });
  return periods.map(toBoardPeriod);
}

export async function listTimetableTeachers(tenantId: string) {
  const memberships = await prisma.membership.findMany({
    where: { tenantId, role: "TEACHER", user: { status: "active" } },
    select: {
      user: { select: { id: true, firstName: true, lastName: true, email: true } },
    },
  });
  return memberships
    .map((membership) => membership.user)
    .sort((a, b) => `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`));
}

export async function getClassTimetable(
  tenantId: string,
  schoolClassId: string,
  academicYearId: string,
) {
  const [schoolClass, academicYear] = await Promise.all([
    prisma.schoolClass.findFirst({
      where: { id: schoolClassId, tenantId },
      select: { id: true, name: true },
    }),
    prisma.academicYear.findFirst({
      where: { id: academicYearId, tenantId },
      select: { id: true, name: true, isCurrent: true },
    }),
  ]);
  if (!schoolClass || !academicYear) return null;

  const slots = await prisma.timetableSlot.findMany({
    where: { tenantId, academicYearId, schoolClassId },
    orderBy: [{ dayOfWeek: "asc" }, { timetablePeriod: { startMinute: "asc" } }],
    select: {
      id: true,
      dayOfWeek: true,
      room: true,
      timetablePeriodId: true,
      subject: { select: { name: true } },
      teacher: { select: { firstName: true, lastName: true } },
    },
  });

  return {
    schoolClass,
    academicYear,
    slots: slots.map(
      (slot): TimetableSlotView => ({
        id: slot.id,
        dayOfWeek: slot.dayOfWeek,
        periodId: slot.timetablePeriodId,
        primary: slot.subject.name,
        secondary: slot.teacher ? `${slot.teacher.firstName} ${slot.teacher.lastName}` : null,
        room: slot.room,
      }),
    ),
  };
}

export async function getTeacherTimetable(
  tenantId: string,
  teacherUserId: string,
  academicYearId: string,
) {
  const [membership, academicYear] = await Promise.all([
    prisma.membership.findFirst({
      where: { tenantId, userId: teacherUserId, role: "TEACHER" },
      select: { user: { select: { id: true, firstName: true, lastName: true } } },
    }),
    prisma.academicYear.findFirst({
      where: { id: academicYearId, tenantId },
      select: { id: true, name: true, isCurrent: true },
    }),
  ]);
  if (!membership || !academicYear) return null;

  const slots = await prisma.timetableSlot.findMany({
    where: { tenantId, academicYearId, teacherUserId },
    orderBy: [{ dayOfWeek: "asc" }, { timetablePeriod: { startMinute: "asc" } }],
    select: {
      id: true,
      dayOfWeek: true,
      room: true,
      timetablePeriodId: true,
      subject: { select: { name: true } },
      schoolClass: { select: { name: true } },
    },
  });

  return {
    teacher: membership.user,
    academicYear,
    slots: slots.map(
      (slot): TimetableSlotView => ({
        id: slot.id,
        dayOfWeek: slot.dayOfWeek,
        periodId: slot.timetablePeriodId,
        primary: slot.subject.name,
        secondary: slot.schoolClass.name,
        room: slot.room,
      }),
    ),
  };
}

export async function saveSubject(tenantId: string, input: SubjectInput) {
  const existing = await prisma.subject.findFirst({
    where: { tenantId, name: input.name },
    select: { id: true },
  });

  try {
    const subject = existing
      ? await prisma.subject.update({
          where: { id: existing.id },
          data: { name: input.name, code: input.code ?? null },
        })
      : await prisma.subject.create({
          data: { tenantId, name: input.name, code: input.code ?? null },
        });

    return { subject, created: !existing };
  } catch (error) {
    if ((error as { code?: string }).code === "P2002") {
      throw new Error("A subject with that name or code already exists.");
    }
    throw error;
  }
}

export async function saveTimetablePeriod(tenantId: string, input: TimetablePeriodInput) {
  const startMinute = parseTimeToMinutes(input.startTime);
  const endMinute = parseTimeToMinutes(input.endTime);
  if (startMinute === null || endMinute === null || endMinute <= startMinute) {
    throw new Error("The end time must be after the start time.");
  }

  const existing = await prisma.timetablePeriod.findFirst({
    where: { tenantId, name: input.name },
    select: { id: true },
  });

  const overlapping = await prisma.timetablePeriod.findFirst({
    where: {
      tenantId,
      ...(existing ? { id: { not: existing.id } } : {}),
      startMinute: { lt: endMinute },
      endMinute: { gt: startMinute },
    },
    select: { name: true },
  });
  if (overlapping) {
    throw new Error(`That period overlaps ${overlapping.name}.`);
  }

  try {
    const period = existing
      ? await prisma.timetablePeriod.update({
          where: { id: existing.id },
          data: { name: input.name, startMinute, endMinute },
        })
      : await prisma.timetablePeriod.create({
          data: { tenantId, name: input.name, startMinute, endMinute },
        });

    return { period: toBoardPeriod(period), created: !existing };
  } catch (error) {
    if ((error as { code?: string }).code === "P2002") {
      throw new Error("A period with that name already exists.");
    }
    throw error;
  }
}

export async function saveTimetableSlot(tenantId: string, input: TimetableSlotInput) {
  const [academicYear, schoolClass, subject, period] = await Promise.all([
    prisma.academicYear.findFirst({
      where: { id: input.academicYearId, tenantId },
      select: { id: true, name: true },
    }),
    prisma.schoolClass.findFirst({
      where: { id: input.schoolClassId, tenantId },
      select: { id: true, name: true },
    }),
    prisma.subject.findFirst({
      where: { id: input.subjectId, tenantId },
      select: { id: true, name: true },
    }),
    prisma.timetablePeriod.findFirst({
      where: { id: input.timetablePeriodId, tenantId },
      select: { id: true, name: true, startMinute: true, endMinute: true },
    }),
  ]);

  if (!academicYear) throw new Error("Academic year not found.");
  if (!schoolClass) throw new Error("Class not found.");
  if (!subject) throw new Error("Subject not found.");
  if (!period) throw new Error("Period not found.");

  if (input.teacherUserId) {
    const membership = await prisma.membership.findFirst({
      where: {
        tenantId,
        userId: input.teacherUserId,
        role: "TEACHER",
        user: { status: "active" },
      },
      select: { userId: true },
    });
    if (!membership) throw new Error("Teacher not found.");
  }

  const classConflict = await prisma.timetableSlot.findFirst({
    where: {
      tenantId,
      academicYearId: input.academicYearId,
      schoolClassId: input.schoolClassId,
      dayOfWeek: input.dayOfWeek,
      timetablePeriodId: input.timetablePeriodId,
    },
    select: { id: true },
  });
  if (classConflict) throw new Error("This class already has a lesson in that period.");

  if (input.teacherUserId) {
    const sameDay = await prisma.timetableSlot.findMany({
      where: {
        tenantId,
        academicYearId: input.academicYearId,
        teacherUserId: input.teacherUserId,
        dayOfWeek: input.dayOfWeek,
      },
      select: {
        id: true,
        schoolClass: { select: { name: true } },
        subject: { select: { name: true } },
        timetablePeriod: { select: { startMinute: true, endMinute: true } },
      },
    });
    const clash = sameDay.find(
      (slot) =>
        slot.timetablePeriod.startMinute < period.endMinute &&
        period.startMinute < slot.timetablePeriod.endMinute,
    );
    if (clash) {
      throw new Error(
        `That teacher is already booked for ${clash.schoolClass.name} (${clash.subject.name}) at that time.`,
      );
    }
  }

  try {
    const slot = await prisma.timetableSlot.create({
      data: {
        tenantId,
        academicYearId: input.academicYearId,
        schoolClassId: input.schoolClassId,
        subjectId: input.subjectId,
        timetablePeriodId: input.timetablePeriodId,
        teacherUserId: input.teacherUserId ?? null,
        dayOfWeek: input.dayOfWeek,
        room: input.room ?? null,
      },
      select: {
        id: true,
        dayOfWeek: true,
        room: true,
        timetablePeriodId: true,
        schoolClass: { select: { name: true } },
        subject: { select: { name: true } },
        teacher: { select: { firstName: true, lastName: true } },
      },
    });

    return {
      slot: {
        id: slot.id,
        dayOfWeek: slot.dayOfWeek,
        periodId: slot.timetablePeriodId,
        primary: slot.subject.name,
        secondary: slot.teacher ? `${slot.teacher.firstName} ${slot.teacher.lastName}` : null,
        room: slot.room,
      } satisfies TimetableSlotView,
      schoolClassName: slot.schoolClass.name,
      subjectName: subject.name,
      periodName: period.name,
      academicYearName: academicYear.name,
    };
  } catch (error) {
    if ((error as { code?: string }).code === "P2002") {
      throw new Error("This class already has a lesson in that period.");
    }
    throw error;
  }
}

export async function deleteTimetableSlot(tenantId: string, slotId: string) {
  const slot = await prisma.timetableSlot.findFirst({
    where: { id: slotId, tenantId },
    select: {
      id: true,
      dayOfWeek: true,
      schoolClass: { select: { name: true } },
      subject: { select: { name: true } },
      timetablePeriod: { select: { name: true } },
    },
  });
  if (!slot) throw new Error("Lesson not found.");

  await prisma.timetableSlot.delete({ where: { id: slot.id } });

  return {
    id: slot.id,
    schoolClassName: slot.schoolClass.name,
    subjectName: slot.subject.name,
    periodName: slot.timetablePeriod.name,
    dayOfWeek: slot.dayOfWeek,
  };
}
