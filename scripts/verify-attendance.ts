import { PrismaClient } from "@prisma/client";
import { createHash, randomBytes } from "node:crypto";
import { addDaysToKey, dateKeyToDate, todayKey } from "@/lib/dates";
import {
  getAttendanceSummary,
  getClassRegister,
  saveClassRegister,
} from "@/lib/repositories/attendance";
import { getPortalChildAttendance } from "@/lib/repositories/portal";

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
      userAgent: "verify-attendance",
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
  const teacher = await sessionFor("teacher@kianda.ac.ke", tenant.id);
  const bursar = await sessionFor("bursar@kianda.ac.ke", tenant.id);
  const parent = await sessionFor("grace.wanjiru@example.com", tenant.id);
  const tokens = [teacher.token, bursar.token, parent.token];

  const gradeTwo = await prisma.schoolClass.findFirstOrThrow({
    where: { tenantId: tenant.id, name: "Grade 2" },
    include: {
      students: {
        where: { status: "active" },
        orderBy: { admissionNo: "asc" },
      },
    },
  });
  if (gradeTwo.students.length < 2) throw new Error("Grade 2 needs at least two active learners.");

  const grace = await prisma.guardian.findFirstOrThrow({
    where: { tenantId: tenant.id, userId: parent.userId },
    include: { students: { include: { student: true } } },
  });
  const ownChild = grace.students
    .map((link) => link.student)
    .find((student) => student.schoolClassId === gradeTwo.id);
  if (!ownChild) throw new Error("The seeded parent needs a learner in Grade 2.");
  const classmate = gradeTwo.students.find((student) => student.id !== ownChild.id)!;
  const linkedIds = grace.students.map((link) => link.studentId);
  const outsider = await prisma.student.findFirstOrThrow({
    where: {
      tenantId: tenant.id,
      status: "active",
      schoolClassId: { not: gradeTwo.id },
      id: { notIn: linkedIds },
    },
  });

  const stamp = Date.now().toString(36);
  const dateKey = addDaysToKey(todayKey(tenant.timezone), -60);
  const date = dateKeyToDate(dateKey);

  // ---- Register writes --------------------------------------------------
  const firstSave = await saveClassRegister(tenant.id, teacher.userId, {
    schoolClassId: gradeTwo.id,
    date: dateKey,
    entries: [
      { studentId: ownChild.id, status: "PRESENT" },
      { studentId: classmate.id, status: "ABSENT", note: "Sick" },
    ],
  });
  check(
    "register saves the marked statuses",
    firstSave.counts.marked === 2 && firstSave.counts.present === 1 && firstSave.counts.absent === 1,
    JSON.stringify(firstSave.counts),
  );

  const stored = await prisma.attendance.findMany({
    where: { tenantId: tenant.id, date, studentId: { in: [ownChild.id, classmate.id] } },
  });
  check(
    "attendance rows carry the tenant and class",
    stored.length === 2 &&
      stored.every((row) => row.tenantId === tenant.id && row.schoolClassId === gradeTwo.id),
  );
  check("attendance notes are stored", stored.some((row) => row.note === "Sick"));

  const secondSave = await saveClassRegister(tenant.id, teacher.userId, {
    schoolClassId: gradeTwo.id,
    date: dateKey,
    entries: [
      { studentId: ownChild.id, status: "PRESENT" },
      { studentId: classmate.id, status: "PRESENT" },
    ],
  });
  const corrected = await prisma.attendance.findMany({
    where: { tenantId: tenant.id, date, studentId: { in: [ownChild.id, classmate.id] } },
  });
  check(
    "saving again corrects instead of duplicating",
    corrected.length === 2 &&
      corrected.every((row) => row.status === "PRESENT") &&
      secondSave.counts.present === 2,
  );

  await expectReject(
    "future dates are refused",
    () =>
      saveClassRegister(tenant.id, teacher.userId, {
        schoolClassId: gradeTwo.id,
        date: addDaysToKey(todayKey(tenant.timezone), 1),
        entries: [{ studentId: ownChild.id, status: "PRESENT" }],
      }),
    "Future dates",
  );

  await expectReject(
    "a learner outside the class is refused",
    () =>
      saveClassRegister(tenant.id, teacher.userId, {
        schoolClassId: gradeTwo.id,
        date: dateKey,
        entries: [{ studentId: outsider.id, status: "PRESENT" }],
      }),
    "not in this class",
  );

  // ---- Cross-tenant refusal --------------------------------------------
  const other = await prisma.tenant.create({
    data: {
      slug: `attendance-other-${stamp}`,
      name: "Attendance Other School",
      currency: "KES",
      timezone: "Africa/Nairobi",
    },
  });
  const otherClass = await prisma.schoolClass.create({
    data: { tenantId: other.id, name: "Other Class", level: "primary" },
  });
  await expectReject(
    "a class from another tenant is refused",
    () =>
      saveClassRegister(tenant.id, teacher.userId, {
        schoolClassId: otherClass.id,
        date: dateKey,
        entries: [{ studentId: ownChild.id, status: "PRESENT" }],
      }),
    "Class not found",
  );

  // ---- Repository reads -------------------------------------------------
  const register = await getClassRegister(tenant.id, gradeTwo.id, dateKey);
  check(
    "class register resolves the saved rows",
    !!register &&
      register.rows.some(
        (row) => row.id === ownChild.id && row.status === "PRESENT",
      ) &&
      register.marked === 2,
  );

  const summary = await getAttendanceSummary(tenant.id, dateKey);
  const gradeRow = summary.rows.find((row) => row.id === gradeTwo.id);
  check(
    "daily summary counts the class",
    !!gradeRow && gradeRow.marked === 2 && gradeRow.present === 2 && gradeRow.rate === 100,
    gradeRow ? JSON.stringify(gradeRow) : "missing class row",
  );

  const portalOwn = await getPortalChildAttendance(tenant.id, grace.id, ownChild.id, 200);
  check(
    "guardian reads their own child's attendance",
    !!portalOwn && portalOwn.records.some((record) => record.dateKey === dateKey),
  );
  const portalOther = await getPortalChildAttendance(tenant.id, grace.id, outsider.id, 200);
  check("guardian cannot read an unlinked child's attendance", portalOther === null);

  // ---- HTTP pages -------------------------------------------------------
  const teacherPage = await get("/attendance", teacher.token);
  check(
    "teacher opens the register page",
    teacherPage.status === 200 &&
      teacherPage.body.includes("Attendance") &&
      teacherPage.body.includes("Save register") &&
      teacherPage.body.includes("Grade 2"),
    `status ${teacherPage.status}`,
  );

  const registerPage = await get(
    `/attendance?classId=${gradeTwo.id}&date=${dateKey}`,
    teacher.token,
  );
  check(
    "register page lists the class roster",
    registerPage.status === 200 &&
      registerPage.body.includes(ownChild.lastName) &&
      registerPage.body.includes(classmate.lastName),
    `status ${registerPage.status}`,
  );

  const summaryPage = await get(`/attendance/summary?date=${dateKey}`, teacher.token);
  check(
    "summary page renders live counts",
    summaryPage.status === 200 &&
      summaryPage.body.includes("Attendance summary") &&
      summaryPage.body.includes("Grade 2") &&
      summaryPage.body.includes("100%"),
    `status ${summaryPage.status}`,
  );

  const bursarPage = await get(
    `/attendance?classId=${gradeTwo.id}&date=${dateKey}`,
    bursar.token,
  );
  check(
    "bursar can read attendance but cannot mark it",
    bursarPage.status === 200 &&
      bursarPage.body.includes("Read-only") &&
      !bursarPage.body.includes("Save register"),
    `status ${bursarPage.status}`,
  );

  const parentStaffPage = await get("/attendance", parent.token);
  check(
    "parent is redirected away from the staff register",
    parentStaffPage.status === 307 && parentStaffPage.location === "/portal",
    `status ${parentStaffPage.status} -> ${parentStaffPage.location}`,
  );

  const anonymousPage = await get("/attendance");
  check("anonymous visitors are sent to login", anonymousPage.status === 307);

  const foreignClassPage = await get(`/attendance?classId=${otherClass.id}`, teacher.token);
  check(
    "a foreign class id is not honoured",
    foreignClassPage.status === 200 && !foreignClassPage.body.includes("Other Class"),
    `status ${foreignClassPage.status}`,
  );

  const portalChildPage = await get(`/portal/children/${ownChild.id}`, parent.token);
  check(
    "portal child page shows attendance",
    portalChildPage.status === 200 &&
      portalChildPage.body.includes("Attendance") &&
      portalChildPage.body.includes("Marked days"),
    `status ${portalChildPage.status}`,
  );

  const portalHome = await get("/portal", parent.token);
  check(
    "portal home shows today's attendance",
    portalHome.status === 200 && portalHome.body.includes("Attendance today"),
    `status ${portalHome.status}`,
  );

  const portalForeign = await get(`/portal/children/${outsider.id}`, parent.token);
  check("portal child page still 404s for an unlinked learner", portalForeign.status === 404);

  // ---- Cleanup ----------------------------------------------------------
  await prisma.attendance.deleteMany({
    where: { tenantId: tenant.id, date, studentId: { in: [ownChild.id, classmate.id] } },
  });
  await prisma.tenant.delete({ where: { id: other.id } });
  await prisma.session.deleteMany({
    where: {
      tokenHash: {
        in: tokens.map((token) => createHash("sha256").update(token).digest("hex")),
      },
    },
  });

  console.log("");
  if (failures > 0) {
    console.error(`${failures} attendance check(s) failed.`);
    process.exitCode = 1;
  } else {
    console.log("All attendance checks passed.");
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
