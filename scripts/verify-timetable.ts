import { PrismaClient } from "@prisma/client";
import { createHash, randomBytes } from "node:crypto";
import {
  deleteTimetableSlot,
  getClassTimetable,
  getTeacherTimetable,
  saveSubject,
  saveTimetablePeriod,
  saveTimetableSlot,
} from "@/lib/repositories/timetable";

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
      userAgent: "verify-timetable",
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
  const currentYear = await prisma.academicYear.findFirstOrThrow({
    where: { tenantId: tenant.id, isCurrent: true },
  });
  const previousYear = await prisma.academicYear.findFirstOrThrow({
    where: { tenantId: tenant.id, isCurrent: false },
    orderBy: { startDate: "desc" },
  });
  const admin = await sessionFor("admin@kianda.ac.ke", tenant.id);
  const bursar = await sessionFor("bursar@kianda.ac.ke", tenant.id);
  const teacher = await sessionFor("teacher@kianda.ac.ke", tenant.id);
  const parent = await sessionFor("grace.wanjiru@example.com", tenant.id);
  const tokens = [admin.token, bursar.token, teacher.token, parent.token];

  const stamp = Date.now().toString(36);
  let tempClassId: string | null = null;
  let secondClassId: string | null = null;
  let tempSubjectId: string | null = null;
  let tempPeriodId: string | null = null;
  let otherTenantId: string | null = null;
  let otherYearId: string | null = null;

  try {
    // ---- Setup -----------------------------------------------------------
    const tempClass = await prisma.schoolClass.create({
      data: { tenantId: tenant.id, name: `Verify TT ${stamp}`, level: "primary" },
    });
    tempClassId = tempClass.id;

    const secondClass = await prisma.schoolClass.create({
      data: { tenantId: tenant.id, name: `Verify TT B ${stamp}`, level: "primary" },
    });
    secondClassId = secondClass.id;

    const subject = await saveSubject(tenant.id, {
      name: `Verify Subject ${stamp}`,
      code: `V${stamp.slice(-6).toUpperCase()}`,
    });
    tempSubjectId = subject.subject.id;

    const period = await saveTimetablePeriod(tenant.id, {
      name: `Verify Period ${stamp}`,
      startTime: "14:00",
      endTime: "14:40",
    });
    tempPeriodId = period.period.id;

    check(
      "period stores numeric start and end minutes",
      period.period.startMinute === 14 * 60 && period.period.endMinute === 14 * 60 + 40,
      JSON.stringify([period.period.startMinute, period.period.endMinute]),
    );

    // ---- Lesson placement and clash detection ---------------------------
    const saved = await saveTimetableSlot(tenant.id, {
      academicYearId: currentYear.id,
      schoolClassId: tempClassId,
      subjectId: tempSubjectId,
      timetablePeriodId: tempPeriodId,
      teacherUserId: teacher.userId,
      dayOfWeek: 1,
      room: "Verify Room",
    });
    check(
      "a lesson is saved for the selected class, period and academic year",
      saved.schoolClassName === tempClass.name &&
        saved.subjectName === `Verify Subject ${stamp}` &&
        saved.slot.dayOfWeek === 1 &&
        saved.slot.secondary !== null &&
        saved.academicYearName === currentYear.name,
      JSON.stringify([
        saved.schoolClassName,
        saved.subjectName,
        saved.slot.dayOfWeek,
        saved.academicYearName,
      ]),
    );

    await expectReject(
      "the same class cannot be double-booked in one period",
      () =>
        saveTimetableSlot(tenant.id, {
          academicYearId: currentYear.id,
          schoolClassId: tempClassId!,
          subjectId: tempSubjectId!,
          timetablePeriodId: tempPeriodId!,
          teacherUserId: teacher.userId,
          dayOfWeek: 1,
        }),
      "already has a lesson",
    );

    await expectReject(
      "the same teacher cannot be in two classes at once",
      () =>
        saveTimetableSlot(tenant.id, {
          academicYearId: currentYear.id,
          schoolClassId: secondClassId!,
          subjectId: tempSubjectId!,
          timetablePeriodId: tempPeriodId!,
          teacherUserId: teacher.userId,
          dayOfWeek: 1,
        }),
      "already booked",
    );

    const nextYearSlot = await saveTimetableSlot(tenant.id, {
      academicYearId: previousYear.id,
      schoolClassId: tempClassId,
      subjectId: tempSubjectId,
      timetablePeriodId: tempPeriodId,
      teacherUserId: teacher.userId,
      dayOfWeek: 1,
      room: "Old Room",
    });
    check(
      "the same class and period are versioned by academic year",
      nextYearSlot.schoolClassName === tempClass.name &&
        nextYearSlot.academicYearName === previousYear.name,
      JSON.stringify([nextYearSlot.schoolClassName, nextYearSlot.academicYearName]),
    );

    await expectReject(
      "periods cannot overlap another period",
      () =>
        saveTimetablePeriod(tenant.id, {
          name: `Verify Overlap ${stamp}`,
          startTime: "14:20",
          endTime: "15:00",
        }),
      "overlaps",
    );

    await expectReject(
      "a period must end after it starts",
      () =>
        saveTimetablePeriod(tenant.id, {
          name: `Verify Bad ${stamp}`,
          startTime: "15:00",
          endTime: "14:00",
        }),
      "end time must be after",
    );

    await expectReject(
      "only serving teachers can be assigned",
      () =>
        saveTimetableSlot(tenant.id, {
          academicYearId: currentYear.id,
          schoolClassId: secondClassId!,
          subjectId: tempSubjectId!,
          timetablePeriodId: tempPeriodId!,
          teacherUserId: parent.userId,
          dayOfWeek: 2,
        }),
      "Teacher not found",
    );

    // ---- Tenant isolation ------------------------------------------------
    const other = await prisma.tenant.create({
      data: { slug: `tt-other-${stamp}`, name: "Timetable Other School" },
    });
    otherTenantId = other.id;
    const otherYear = await prisma.academicYear.create({
      data: {
        tenantId: other.id,
        name: "Other Year",
        startDate: new Date("2026-01-05T00:00:00Z"),
        endDate: new Date("2026-12-04T00:00:00Z"),
        isCurrent: true,
      },
    });
    otherYearId = otherYear.id;
    const otherClass = await prisma.schoolClass.create({
      data: { tenantId: other.id, name: "Other Class" },
    });
    const otherSubject = await prisma.subject.create({
      data: { tenantId: other.id, name: "Other Subject" },
    });
    const otherPeriod = await prisma.timetablePeriod.create({
      data: { tenantId: other.id, name: "Other Period", startMinute: 600, endMinute: 640 },
    });

    await expectReject(
      "an academic year from another tenant is refused",
      () =>
        saveTimetableSlot(tenant.id, {
          academicYearId: otherYearId!,
          schoolClassId: tempClassId!,
          subjectId: tempSubjectId!,
          timetablePeriodId: tempPeriodId!,
          dayOfWeek: 2,
        }),
      "Academic year not found",
    );

    await expectReject(
      "a subject from another tenant is refused",
      () =>
        saveTimetableSlot(tenant.id, {
          academicYearId: currentYear.id,
          schoolClassId: tempClassId!,
          subjectId: otherSubject.id,
          timetablePeriodId: tempPeriodId!,
          dayOfWeek: 2,
        }),
      "Subject not found",
    );

    await expectReject(
      "a period from another tenant is refused",
      () =>
        saveTimetableSlot(tenant.id, {
          academicYearId: currentYear.id,
          schoolClassId: tempClassId!,
          subjectId: tempSubjectId!,
          timetablePeriodId: otherPeriod.id,
          dayOfWeek: 2,
        }),
      "Period not found",
    );

    await expectReject(
      "a class from another tenant is refused",
      () =>
        saveTimetableSlot(other.id, {
          academicYearId: otherYear.id,
          schoolClassId: tempClassId!,
          subjectId: otherSubject.id,
          timetablePeriodId: otherPeriod.id,
          dayOfWeek: 2,
        }),
      "Class not found",
    );

    check(
      "class timetables are not readable across tenants",
      (await getClassTimetable(other.id, tempClassId, otherYear.id)) === null,
    );
    check(
      "teacher timetables are not readable across tenants",
      (await getTeacherTimetable(other.id, teacher.userId, otherYear.id)) === null,
    );

    // ---- Removal ---------------------------------------------------------
    const removable = await saveTimetableSlot(tenant.id, {
      academicYearId: currentYear.id,
      schoolClassId: secondClassId,
      subjectId: tempSubjectId,
      timetablePeriodId: tempPeriodId,
      teacherUserId: teacher.userId,
      dayOfWeek: 2,
    });
    await deleteTimetableSlot(tenant.id, removable.slot.id);
    check(
      "a lesson can be removed",
      (await prisma.timetableSlot.count({ where: { id: removable.slot.id, tenantId: tenant.id } })) === 0,
    );
    await expectReject(
      "removing the same lesson twice is refused",
      () => deleteTimetableSlot(tenant.id, removable.slot.id),
      "Lesson not found",
    );

    // ---- HTTP pages -------------------------------------------------------
    const adminPage = await get("/timetable", admin.token);
    check(
      "admin opens the timetable board",
      adminPage.status === 200 &&
        adminPage.body.includes("Timetable") &&
        adminPage.body.includes("Academic year") &&
        adminPage.body.includes(currentYear.name) &&
        adminPage.body.includes("Add a lesson") &&
        adminPage.body.includes("Period 1"),
      `status ${adminPage.status}`,
    );

    const previousYearPage = await get(
      `/timetable?year=${previousYear.id}&view=class:${tempClassId}`,
      admin.token,
    );
    check(
      "the timetable page switches to another academic year",
      previousYearPage.status === 200 &&
        previousYearPage.body.includes(previousYear.name) &&
        previousYearPage.body.includes("Old Room"),
      `status ${previousYearPage.status}`,
    );

    const bursarPage = await get("/timetable", bursar.token);
    check(
      "bursar can read timetables without the editor",
      bursarPage.status === 200 &&
        bursarPage.body.includes("Timetable") &&
        !bursarPage.body.includes("Add a lesson") &&
        bursarPage.body.includes("You can view timetables"),
      `status ${bursarPage.status}`,
    );

    const teacherPage = await get("/timetable", teacher.token);
    check(
      "teacher lands on their own timetable",
      teacherPage.status === 200 &&
        teacherPage.body.includes("Teacher timetable") &&
        teacherPage.body.includes("Grace Njeri — weekly timetable") &&
        !teacherPage.body.includes("Add a lesson"),
      `status ${teacherPage.status}`,
    );

    const parentPage = await get("/timetable", parent.token);
    check(
      "parent is redirected away from the staff timetable",
      parentPage.status === 307 && parentPage.location === "/portal",
      `status ${parentPage.status} -> ${parentPage.location}`,
    );

    const anonymousPage = await get("/timetable");
    check("anonymous visitors are sent to login", anonymousPage.status === 307);

    const ownChild = await prisma.studentGuardian.findFirst({
      where: { guardian: { tenantId: tenant.id, user: { email: "grace.wanjiru@example.com" } } },
      select: { studentId: true },
    });
    check("seeded parent has a linked learner", !!ownChild);
    if (ownChild) {
      const portalPage = await get(`/portal/children/${ownChild.studentId}`, parent.token);
      check(
        "parent sees the learner's class timetable in the portal",
        portalPage.status === 200 &&
          portalPage.body.includes("Class timetable") &&
          portalPage.body.includes("Mathematics"),
        `status ${portalPage.status}`,
      );
    }
  } finally {
    // ---- Cleanup ---------------------------------------------------------
    if (tempClassId) {
      await prisma.schoolClass.deleteMany({ where: { id: tempClassId, tenantId: tenant.id } });
    }
    if (secondClassId) {
      await prisma.schoolClass.deleteMany({ where: { id: secondClassId, tenantId: tenant.id } });
    }
    if (tempPeriodId) {
      await prisma.timetablePeriod.deleteMany({ where: { id: tempPeriodId, tenantId: tenant.id } });
    }
    if (tempSubjectId) {
      await prisma.subject.deleteMany({ where: { id: tempSubjectId, tenantId: tenant.id } });
    }
    if (otherTenantId) {
      await prisma.tenant.deleteMany({ where: { id: otherTenantId } });
    }
    await prisma.session.deleteMany({
      where: {
        tokenHash: {
          in: tokens.map((token) => createHash("sha256").update(token).digest("hex")),
        },
      },
    });
  }

  console.log("");
  if (failures > 0) {
    console.error(`${failures} timetable check(s) failed.`);
    process.exitCode = 1;
  } else {
    console.log("All timetable checks passed.");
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
