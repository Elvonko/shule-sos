import { prisma } from "@/lib/db";
import { attendanceRate, type AttendanceStatus } from "@/lib/attendance";
import { dateKeyToDate, dateToKey, todayKey } from "@/lib/dates";
import type { AttendanceRegisterInput } from "@/lib/validators";

type Counts = {
  marked: number;
  present: number;
  absent: number;
  late: number;
  excused: number;
};

function tally(entries: Array<{ status: string }>): Counts {
  const counts: Counts = { marked: entries.length, present: 0, absent: 0, late: 0, excused: 0 };
  for (const entry of entries) {
    if (entry.status === "PRESENT") counts.present += 1;
    else if (entry.status === "ABSENT") counts.absent += 1;
    else if (entry.status === "LATE") counts.late += 1;
    else if (entry.status === "EXCUSED") counts.excused += 1;
  }
  return counts;
}

export async function listAttendanceClasses(tenantId: string) {
  return prisma.schoolClass.findMany({
    where: { tenantId },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      _count: { select: { students: { where: { status: "active" } } } },
    },
  });
}

export async function getClassRegister(
  tenantId: string,
  schoolClassId: string,
  dateKey: string,
) {
  const schoolClass = await prisma.schoolClass.findFirst({
    where: { id: schoolClassId, tenantId },
    select: {
      id: true,
      name: true,
      students: {
        where: { status: "active" },
        orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
        select: { id: true, firstName: true, lastName: true, admissionNo: true },
      },
    },
  });
  if (!schoolClass) return null;

  const records = await prisma.attendance.findMany({
    where: { tenantId, schoolClassId, date: dateKeyToDate(dateKey) },
    select: { studentId: true, status: true, note: true },
  });
  const existing = new Map(records.map((record) => [record.studentId, record]));

  return {
    id: schoolClass.id,
    name: schoolClass.name,
    date: dateKey,
    rows: schoolClass.students.map((student) => {
      const record = existing.get(student.id);
      return {
        ...student,
        status: record?.status ?? null,
        note: record?.note ?? null,
      };
    }),
    marked: records.length,
  };
}

export async function saveClassRegister(
  tenantId: string,
  actorUserId: string,
  input: AttendanceRegisterInput,
) {
  const tenant = await prisma.tenant.findUniqueOrThrow({
    where: { id: tenantId },
    select: { timezone: true },
  });
  const today = todayKey(tenant.timezone);
  if (input.date > today) {
    throw new Error("Future dates cannot be marked.");
  }

  const schoolClass = await prisma.schoolClass.findFirst({
    where: { id: input.schoolClassId, tenantId },
    select: {
      id: true,
      name: true,
      students: { where: { status: "active" }, select: { id: true } },
    },
  });
  if (!schoolClass) throw new Error("Class not found.");
  if (schoolClass.students.length === 0) {
    throw new Error("This class has no active learners.");
  }

  const roster = new Set(schoolClass.students.map((student) => student.id));
  if (input.entries.some((entry) => !roster.has(entry.studentId))) {
    throw new Error("One or more learners are not in this class.");
  }

  const date = dateKeyToDate(input.date);
  await prisma.$transaction(
    input.entries.map((entry) =>
      prisma.attendance.upsert({
        where: { studentId_date: { studentId: entry.studentId, date } },
        create: {
          tenantId,
          studentId: entry.studentId,
          schoolClassId: schoolClass.id,
          date,
          status: entry.status,
          note: entry.note ?? null,
          recordedByUserId: actorUserId,
        },
        update: {
          schoolClassId: schoolClass.id,
          status: entry.status,
          note: entry.note ?? null,
          recordedByUserId: actorUserId,
        },
      }),
    ),
  );

  return {
    schoolClassId: schoolClass.id,
    className: schoolClass.name,
    date: input.date,
    enrolled: schoolClass.students.length,
    counts: tally(input.entries),
  };
}

export async function getAttendanceSummary(tenantId: string, dateKey: string) {
  const [classes, records] = await Promise.all([
    prisma.schoolClass.findMany({
      where: { tenantId },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        _count: { select: { students: { where: { status: "active" } } } },
      },
    }),
    prisma.attendance.findMany({
      where: { tenantId, date: dateKeyToDate(dateKey) },
      select: { schoolClassId: true, status: true },
    }),
  ]);

  const byClass = new Map<string, Array<{ status: string }>>();
  for (const record of records) {
    const list = byClass.get(record.schoolClassId) ?? [];
    list.push({ status: record.status });
    byClass.set(record.schoolClassId, list);
  }

  const rows = classes.map((schoolClass) => {
    const entries = byClass.get(schoolClass.id) ?? [];
    const counts = tally(entries);
    return {
      id: schoolClass.id,
      name: schoolClass.name,
      enrolled: schoolClass._count.students,
      ...counts,
      rate: attendanceRate(counts),
    };
  });

  const totals = rows.reduce(
    (sum, row) => ({
      enrolled: sum.enrolled + row.enrolled,
      marked: sum.marked + row.marked,
      present: sum.present + row.present,
      absent: sum.absent + row.absent,
      late: sum.late + row.late,
      excused: sum.excused + row.excused,
    }),
    { enrolled: 0, marked: 0, present: 0, absent: 0, late: 0, excused: 0 },
  );

  return { date: dateKey, rows, totals, rate: attendanceRate(totals) };
}

export async function getStudentAttendance(tenantId: string, studentId: string, take = 30) {
  const records = await prisma.attendance.findMany({
    where: { tenantId, studentId },
    orderBy: { date: "desc" },
    take,
    select: {
      id: true,
      date: true,
      status: true,
      note: true,
      recordedBy: { select: { firstName: true, lastName: true } },
    },
  });

  const counts = tally(records);
  return {
    records: records.map((record) => ({
      ...record,
      status: record.status as AttendanceStatus,
      dateKey: dateToKey(record.date),
    })),
    counts,
    rate: attendanceRate(counts),
  };
}
