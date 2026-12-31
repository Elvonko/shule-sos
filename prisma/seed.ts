import { PrismaClient } from "@prisma/client";
import { hashPassword } from "../src/lib/password";
import { addDaysToKey, dateKeyToDate, todayKey, weekdayOfKey } from "../src/lib/dates";

try {
  process.loadEnvFile();
} catch {
  // .env is optional when DATABASE_URL is already exported.
}

const prisma = new PrismaClient();
const SEED_PASSWORD = process.env.SEED_PASSWORD || "ChangeMe!2026";

const staff = [
  { email: "admin@kianda.ac.ke", firstName: "Amina", lastName: "Wanjiku", phone: "+254700000001", role: "TENANT_ADMIN" as const, isSuperAdmin: false },
  { email: "bursar@kianda.ac.ke", firstName: "Peter", lastName: "Otieno", phone: "+254700000002", role: "BURSAR" as const, isSuperAdmin: false },
  { email: "teacher@kianda.ac.ke", firstName: "Grace", lastName: "Njeri", phone: "+254700000003", role: "TEACHER" as const, isSuperAdmin: false },
  { email: "admin@macrobay.app", firstName: "General", lastName: "Administrator", phone: "+254700000005", role: null, isSuperAdmin: true },
  { email: "super@macrobay.app", firstName: "Platform", lastName: "Admin", phone: "+254700000004", role: null, isSuperAdmin: true },
];

const guardians = [
  { phone: "+254712345001", firstName: "Grace", lastName: "Wanjiru", email: "grace.wanjiru@example.com", nationalId: "11223344", occupation: "Accountant", address: "Kileleshwa, Nairobi" },
  { phone: "+254712345002", firstName: "Mary", lastName: "Otieno", email: "mary.otieno@example.com", nationalId: "22334455", occupation: "Nurse", address: "Lang'ata, Nairobi" },
  { phone: "+254712345003", firstName: "John", lastName: "Mwangi", email: "john.mwangi@example.com", nationalId: "33445566", occupation: "Engineer", address: "Karen, Nairobi" },
  { phone: "+254712345004", firstName: "Halima", lastName: "Hassan", email: "halima.hassan@example.com", nationalId: "44556677", occupation: "Trader", address: "Eastleigh, Nairobi" },
  { phone: "+254712345005", firstName: "Daniel", lastName: "Kiptoo", email: "daniel.kiptoo@example.com", nationalId: "55667788", occupation: "Farmer", address: "Eldoret" },
  { phone: "+254712345006", firstName: "Rose", lastName: "Ochieng", email: "rose.ochieng@example.com", nationalId: "66778899", occupation: "Teacher", address: "Kisumu" },
  { phone: "+254712345007", firstName: "Esther", lastName: "Njoroge", email: "esther.njoroge@example.com", nationalId: "77889900", occupation: "Banker", address: "Runda, Nairobi" },
  { phone: "+254712345008", firstName: "Joseph", lastName: "Mutua", email: "joseph.mutua@example.com", nationalId: "88990011", occupation: "Driver", address: "Machakos" },
  { phone: "+254712345009", firstName: "Jane", lastName: "Onyango", email: "jane.onyango@example.com", nationalId: "99001122", occupation: "Pharmacist", address: "Migori" },
  { phone: "+254712345010", firstName: "Samuel", lastName: "Kimani", email: "samuel.kimani@example.com", nationalId: "10112233", occupation: "Contractor", address: "Thika" },
  { phone: "+254712345011", firstName: "Amina", lastName: "Ali", email: "amina.ali@example.com", nationalId: "11122233", occupation: "Lecturer", address: "Parklands, Nairobi" },
  { phone: "+254712345012", firstName: "Peter", lastName: "Baraza", email: "peter.baraza@example.com", nationalId: "12121212", occupation: "Civil servant", address: "Kakamega" },
];

const students = [
  { admissionNo: "KIA-2026-001", firstName: "Amani", lastName: "Wanjiru", gender: "FEMALE", dob: "2018-03-14", className: "Grade 2", guardianPhone: "+254712345001", relationship: "MOTHER", isPrimary: true, status: "active" },
  { admissionNo: "KIA-2026-002", firstName: "Zawadi", lastName: "Wanjiru", gender: "FEMALE", dob: "2015-09-21", className: "Grade 5", guardianPhone: "+254712345001", relationship: "MOTHER", isPrimary: true, status: "active" },
  { admissionNo: "KIA-2026-003", firstName: "Bella", lastName: "Otieno", gender: "FEMALE", dob: "2017-07-02", className: "Grade 3", guardianPhone: "+254712345002", relationship: "MOTHER", isPrimary: true, status: "active" },
  { admissionNo: "KIA-2026-004", firstName: "Akinyi", lastName: "Otieno", gender: "FEMALE", dob: "2019-11-09", className: "PP2", guardianPhone: "+254712345002", relationship: "MOTHER", isPrimary: true, status: "active" },
  { admissionNo: "KIA-2026-005", firstName: "Ciku", lastName: "Mwangi", gender: "FEMALE", dob: "2016-01-30", className: "Grade 4", guardianPhone: "+254712345003", relationship: "FATHER", isPrimary: true, status: "active" },
  { admissionNo: "KIA-2026-006", firstName: "Njeri", lastName: "Mwangi", gender: "FEMALE", dob: "2014-05-17", className: "Form 1", guardianPhone: "+254712345003", relationship: "FATHER", isPrimary: true, status: "active" },
  { admissionNo: "KIA-2026-007", firstName: "Fatuma", lastName: "Hassan", gender: "FEMALE", dob: "2013-02-11", className: "Form 2", guardianPhone: "+254712345004", relationship: "MOTHER", isPrimary: true, status: "active" },
  { admissionNo: "KIA-2026-008", firstName: "Chebet", lastName: "Kiptoo", gender: "FEMALE", dob: "2018-06-25", className: "Grade 2", guardianPhone: "+254712345005", relationship: "FATHER", isPrimary: true, status: "active" },
  { admissionNo: "KIA-2026-009", firstName: "Jepkoech", lastName: "Kiptoo", gender: "FEMALE", dob: "2016-08-08", className: "Grade 4", guardianPhone: "+254712345005", relationship: "FATHER", isPrimary: true, status: "active" },
  { admissionNo: "KIA-2026-010", firstName: "Achieng", lastName: "Ochieng", gender: "FEMALE", dob: "2019-04-19", className: "PP1", guardianPhone: "+254712345006", relationship: "MOTHER", isPrimary: true, status: "active" },
  { admissionNo: "KIA-2026-011", firstName: "Wambui", lastName: "Njoroge", gender: "FEMALE", dob: "2015-12-03", className: "Grade 5", guardianPhone: "+254712345007", relationship: "MOTHER", isPrimary: true, status: "active" },
  { admissionNo: "KIA-2026-012", firstName: "Mwikali", lastName: "Mutua", gender: "FEMALE", dob: "2017-10-27", className: "Grade 3", guardianPhone: "+254712345008", relationship: "FATHER", isPrimary: true, status: "active" },
  { admissionNo: "KIA-2026-013", firstName: "Adhiambo", lastName: "Onyango", gender: "FEMALE", dob: "2013-09-15", className: "Form 2", guardianPhone: "+254712345009", relationship: "MOTHER", isPrimary: true, status: "active" },
  { admissionNo: "KIA-2026-014", firstName: "Nyambura", lastName: "Kimani", gender: "FEMALE", dob: "2018-01-07", className: "Grade 2", guardianPhone: "+254712345010", relationship: "FATHER", isPrimary: true, status: "active" },
  { admissionNo: "KIA-2026-015", firstName: "Zainab", lastName: "Ali", gender: "FEMALE", dob: "2016-11-22", className: "Grade 4", guardianPhone: "+254712345011", relationship: "MOTHER", isPrimary: true, status: "inactive" },
  { admissionNo: "KIA-2026-016", firstName: "Nasike", lastName: "Baraza", gender: "FEMALE", dob: "2014-08-30", className: "Form 1", guardianPhone: "+254712345012", relationship: "FATHER", isPrimary: true, status: "graduated" },
];

async function main() {
  const passwordHash = await hashPassword(SEED_PASSWORD);
  const staffIds = new Map<string, string>();

  const tenant = await prisma.tenant.upsert({
    where: { slug: "kianda" },
    update: {
      name: "Kianda School",
      motto: "In unity, strength",
      status: "active",
      schoolCategory: "PUBLIC",
      mpesaEnabled: true,
      mpesaShortCode: "174379",
    },
    create: {
      slug: "kianda",
      name: "Kianda School",
      motto: "In unity, strength",
      country: "KE",
      currency: "KES",
      timezone: "Africa/Nairobi",
      schoolCategory: "PUBLIC",
      status: "active",
      mpesaEnabled: true,
      mpesaShortCode: "174379",
    },
  });

  for (const person of staff) {
    const user = await prisma.user.upsert({
      where: { email: person.email },
      update: {
        firstName: person.firstName,
        lastName: person.lastName,
        phone: person.phone,
        passwordHash,
        status: "active",
        isSuperAdmin: person.isSuperAdmin,
      },
      create: {
        email: person.email,
        phone: person.phone,
        passwordHash,
        firstName: person.firstName,
        lastName: person.lastName,
        status: "active",
        isSuperAdmin: person.isSuperAdmin,
      },
    });
    staffIds.set(person.email, user.id);

    if (person.role) {
      await prisma.membership.upsert({
        where: { userId_tenantId: { userId: user.id, tenantId: tenant.id } },
        update: { role: person.role },
        create: { userId: user.id, tenantId: tenant.id, role: person.role },
      });
    }
  }

  const demoOnboarder = await prisma.onboarder.upsert({
    where: { email: "sales@macrobay.app" },
    update: {
      name: "Macrobay Sales",
      phone: "+254700000006",
      defaultCommissionCents: 500000,
      currency: "KES",
      status: "active",
    },
    create: {
      code: "MB-DEMO01",
      name: "Macrobay Sales",
      email: "sales@macrobay.app",
      phone: "+254700000006",
      defaultCommissionCents: 500000,
      currency: "KES",
      status: "active",
    },
  });
  await prisma.onboardingCommission.upsert({
    where: { tenantId: tenant.id },
    update: { onboarderId: demoOnboarder.id },
    create: {
      tenantId: tenant.id,
      onboarderId: demoOnboarder.id,
      amountCents: 500000,
      currency: "KES",
      status: "PENDING",
      notes: "Seeded onboarding commission for testing.",
    },
  });

  const mainCampus = await prisma.campus.upsert({
    where: { tenantId_name: { tenantId: tenant.id, name: "Main Campus" } },
    update: { isMain: true },
    create: {
      tenantId: tenant.id,
      name: "Main Campus",
      address: "P.O. Box 40292, Nairobi",
      isMain: true,
    },
  });

  const juniorCampus = await prisma.campus.upsert({
    where: { tenantId_name: { tenantId: tenant.id, name: "Junior School" } },
    update: {},
    create: {
      tenantId: tenant.id,
      name: "Junior School",
      address: "Lavington, Nairobi",
      isMain: false,
    },
  });

  const year2026 = await prisma.academicYear.upsert({
    where: { tenantId_name: { tenantId: tenant.id, name: "2026" } },
    update: { isCurrent: true },
    create: {
      tenantId: tenant.id,
      name: "2026",
      startDate: new Date("2026-01-05T00:00:00Z"),
      endDate: new Date("2026-12-04T00:00:00Z"),
      isCurrent: true,
    },
  });

  await prisma.academicYear.upsert({
    where: { tenantId_name: { tenantId: tenant.id, name: "2025" } },
    update: { isCurrent: false },
    create: {
      tenantId: tenant.id,
      name: "2025",
      startDate: new Date("2025-01-06T00:00:00Z"),
      endDate: new Date("2025-12-05T00:00:00Z"),
      isCurrent: false,
    },
  });

  const classNames = ["PP1", "PP2", "Grade 1", "Grade 2", "Grade 3", "Grade 4", "Grade 5", "Grade 6", "Form 1", "Form 2"];
  const classes = new Map<string, string>();
  for (const name of classNames) {
    const level = name.startsWith("Form") ? "secondary" : name.startsWith("Grade") ? "primary" : "pre-primary";
    const schoolClass = await prisma.schoolClass.upsert({
      where: { tenantId_name: { tenantId: tenant.id, name } },
      update: { level },
      create: { tenantId: tenant.id, name, level },
    });
    classes.set(name, schoolClass.id);
  }

  const guardianIds = new Map<string, string>();
  for (const person of guardians) {
    const guardian = await prisma.guardian.upsert({
      where: { tenantId_phone: { tenantId: tenant.id, phone: person.phone } },
      update: {
        firstName: person.firstName,
        lastName: person.lastName,
        email: person.email,
        nationalId: person.nationalId,
        occupation: person.occupation,
        address: person.address,
      },
      create: { tenantId: tenant.id, ...person },
    });
    guardianIds.set(person.phone, guardian.id);
  }

  for (const child of students) {
    const isJunior = ["PP1", "PP2", "Grade 1", "Grade 2", "Grade 3"].includes(child.className);
    const student = await prisma.student.upsert({
      where: { tenantId_admissionNo: { tenantId: tenant.id, admissionNo: child.admissionNo } },
      update: {
        firstName: child.firstName,
        lastName: child.lastName,
        gender: child.gender,
        dateOfBirth: new Date(`${child.dob}T00:00:00Z`),
        status: child.status,
        schoolClassId: classes.get(child.className) ?? null,
        campusId: isJunior ? juniorCampus.id : mainCampus.id,
        academicYearId: year2026.id,
      },
      create: {
        tenantId: tenant.id,
        admissionNo: child.admissionNo,
        firstName: child.firstName,
        lastName: child.lastName,
        gender: child.gender,
        dateOfBirth: new Date(`${child.dob}T00:00:00Z`),
        status: child.status,
        admissionDate: new Date("2026-01-05T00:00:00Z"),
        schoolClassId: classes.get(child.className) ?? null,
        campusId: isJunior ? juniorCampus.id : mainCampus.id,
        academicYearId: year2026.id,
      },
    });

    const guardianId = guardianIds.get(child.guardianPhone);
    if (guardianId) {
      await prisma.studentGuardian.upsert({
        where: { studentId_guardianId: { studentId: student.id, guardianId } },
        update: { relationship: child.relationship, isPrimary: child.isPrimary },
        create: {
          studentId: student.id,
          guardianId,
          relationship: child.relationship,
          isPrimary: child.isPrimary,
        },
      });
    }
  }

  // ---- Parent portal: one linked parent account and demo announcements ---
  const parentUser = await prisma.user.upsert({
    where: { email: "grace.wanjiru@example.com" },
    update: {
      firstName: "Grace",
      lastName: "Wanjiru",
      phone: "+254712345001",
      status: "active",
    },
    create: {
      email: "grace.wanjiru@example.com",
      phone: "+254712345001",
      passwordHash,
      firstName: "Grace",
      lastName: "Wanjiru",
      status: "active",
    },
  });

  await prisma.membership.upsert({
    where: { userId_tenantId: { userId: parentUser.id, tenantId: tenant.id } },
    update: { role: "PARENT" },
    create: { userId: parentUser.id, tenantId: tenant.id, role: "PARENT" },
  });

  const graceGuardianId = guardianIds.get("+254712345001");
  if (graceGuardianId) {
    await prisma.guardian.update({
      where: { id: graceGuardianId },
      data: { userId: parentUser.id },
    });
  }

  const adminId = staffIds.get("admin@kianda.ac.ke");
  const bursarId = staffIds.get("bursar@kianda.ac.ke");
  const teacherId = staffIds.get("teacher@kianda.ac.ke");
  const superId = staffIds.get("super@macrobay.app");
  const grade2Id = classes.get("Grade 2") ?? null;
  const amani = await prisma.student.findUnique({
    where: { tenantId_admissionNo: { tenantId: tenant.id, admissionNo: "KIA-2026-001" } },
    select: { id: true },
  });

  const demoMessages: Array<{
    title: string;
    body: string;
    audience: string;
    schoolClassId?: string | null;
    studentId?: string | null;
    status: string;
    createdByUserId: string;
    submittedAt?: Date | null;
    approvedByUserId?: string | null;
    approvedAt?: Date | null;
    rejectionReason?: string | null;
  }> = [
    {
      title: "Term 2 closing day",
      body: "Dear parents, Term 2 closes on Friday 27 March at 12:30 pm. Buses will leave at 1:00 pm. Boarders return on Sunday 12 April before 5:00 pm. Reports will be available in the parent portal on the closing day.",
      audience: "ALL",
      status: "APPROVED",
      createdByUserId: adminId!,
      submittedAt: new Date("2026-03-18T09:00:00Z"),
      approvedByUserId: superId!,
      approvedAt: new Date("2026-03-18T11:30:00Z"),
    },
    {
      title: "Grade 2 swimming lesson change",
      body: "Grade 2 swimming moves from Tuesday to Thursday this week. Please pack a towel, swimming costume and a labelled water bottle. Pick-up time is unchanged.",
      audience: "CLASS",
      schoolClassId: grade2Id,
      status: "APPROVED",
      createdByUserId: teacherId!,
      submittedAt: new Date("2026-03-10T07:45:00Z"),
      approvedByUserId: adminId!,
      approvedAt: new Date("2026-03-10T08:20:00Z"),
    },
    {
      title: "Fee statement reminder",
      body: "Fee statements for Term 2 are now in the portal. Kindly clear any balance before the closing day. If you need a payment plan, contact the bursar's office on weekdays between 8:00 am and 4:00 pm.",
      audience: "ALL",
      status: "APPROVED",
      createdByUserId: bursarId!,
      submittedAt: new Date("2026-02-02T10:00:00Z"),
      approvedByUserId: adminId!,
      approvedAt: new Date("2026-02-02T10:45:00Z"),
    },
    {
      title: "Sports day volunteers needed",
      body: "We are looking for four parent volunteers to help with refreshments at sports day on 14 March. Please contact the school office if you can assist between 8:00 am and noon.",
      audience: "ALL",
      status: "PENDING",
      createdByUserId: teacherId!,
      submittedAt: new Date("2026-03-01T13:15:00Z"),
    },
    {
      title: "Uniform shop price update",
      body: "Draft: the uniform shop will publish new prices from April. Confirm the final list with the supplier before submitting this message.",
      audience: "ALL",
      status: "DRAFT",
      createdByUserId: bursarId!,
    },
    {
      title: "Transport route change for Amani",
      body: "The Runda route will use the new bypass from Monday. Pick-up moves ten minutes earlier to 6:40 am.",
      audience: "STUDENT",
      studentId: amani?.id ?? null,
      status: "REJECTED",
      createdByUserId: teacherId!,
      submittedAt: new Date("2026-03-05T06:30:00Z"),
      approvedByUserId: adminId!,
      rejectionReason: "Please confirm the new pick-up time with the transport desk before this goes out.",
    },
  ];

  const demoTemplates = [
    {
      name: "term_closing_update",
      language: "en_US",
      category: "UTILITY",
      parameterLabels: JSON.stringify(["School name", "Term", "Closing date"]),
      bodyPreview:
        "{{1}}: Term {{2}} closes on {{3}}. Please check the parent portal for pick-up and return details.",
    },
    {
      name: "fees_balance_reminder",
      language: "en_US",
      category: "UTILITY",
      parameterLabels: JSON.stringify(["Learner name", "Outstanding balance"]),
      bodyPreview:
        "Fee reminder for {{1}}. The outstanding balance is {{2}}. Contact the school office if you have already paid.",
    },
  ];

  for (const template of demoTemplates) {
    await prisma.whatsAppTemplate.upsert({
      where: {
        tenantId_name_language: {
          tenantId: tenant.id,
          name: template.name,
          language: template.language,
        },
      },
      update: {
        category: template.category,
        parameterLabels: template.parameterLabels,
        bodyPreview: template.bodyPreview,
        isActive: true,
      },
      create: {
        tenantId: tenant.id,
        ...template,
      },
    });
  }

  for (const demo of demoMessages) {
    const existing = await prisma.message.findFirst({
      where: { tenantId: tenant.id, title: demo.title },
      select: { id: true },
    });
    if (!existing) {
      await prisma.message.create({
        data: { tenantId: tenant.id, ...demo },
      });
    }
  }

  const closingMessage = await prisma.message.findFirst({
    where: { tenantId: tenant.id, title: "Term 2 closing day" },
    select: { id: true },
  });
  if (closingMessage) {
    await prisma.messageRead.upsert({
      where: {
        messageId_userId: { messageId: closingMessage.id, userId: parentUser.id },
      },
      update: {},
      create: { tenantId: tenant.id, messageId: closingMessage.id, userId: parentUser.id },
    });
  }

  // ---- Attendance: last two weeks of weekday registers -------------------
  const attendanceToday = todayKey(tenant.timezone);
  const activeLearners = await prisma.student.findMany({
    where: { tenantId: tenant.id, status: "active", schoolClassId: { not: null } },
    select: { id: true, admissionNo: true, schoolClassId: true },
  });
  const demoStatuses = [
    "PRESENT", "PRESENT", "PRESENT", "PRESENT", "PRESENT", "LATE",
    "PRESENT", "PRESENT", "ABSENT", "EXCUSED", "PRESENT", "PRESENT",
  ];
  for (let offset = 0; offset < 14; offset += 1) {
    const key = addDaysToKey(attendanceToday, -offset);
    const weekday = weekdayOfKey(key);
    if (weekday === 0 || weekday === 6) continue;
    const date = dateKeyToDate(key);
    for (const learner of activeLearners) {
      const seed = [...learner.admissionNo].reduce((sum, char) => sum + char.charCodeAt(0), 0);
      const status =
        offset === 0 && learner.admissionNo === "KIA-2026-001"
          ? "LATE"
          : demoStatuses[(seed + offset) % demoStatuses.length];
      await prisma.attendance.upsert({
        where: { studentId_date: { studentId: learner.id, date } },
        // Re-seeding must not overwrite a correction made in the app.
        update: {},
        create: {
          tenantId: tenant.id,
          studentId: learner.id,
          schoolClassId: learner.schoolClassId!,
          date,
          status,
          recordedByUserId: teacherId!,
        },
      });
    }
  }

  // ---- Timetable: subjects, periods and Grade 2's week -------------------
  const subjectSpecs = [
    { name: "English", code: "ENG" },
    { name: "Kiswahili", code: "KIS" },
    { name: "Mathematics", code: "MAT" },
    { name: "Science", code: "SCI" },
    { name: "Social Studies", code: "SST" },
    { name: "CRE", code: "CRE" },
    { name: "Creative Arts", code: "ART" },
  ];
  const subjectIds = new Map<string, string>();
  for (const spec of subjectSpecs) {
    const subject = await prisma.subject.upsert({
      where: { tenantId_name: { tenantId: tenant.id, name: spec.name } },
      update: { code: spec.code },
      create: { tenantId: tenant.id, name: spec.name, code: spec.code },
    });
    subjectIds.set(spec.name, subject.id);
  }

  const periodSpecs = [
    { name: "Period 1", startMinute: 8 * 60, endMinute: 8 * 60 + 40 },
    { name: "Period 2", startMinute: 8 * 60 + 40, endMinute: 9 * 60 + 20 },
    { name: "Break", startMinute: 9 * 60 + 20, endMinute: 9 * 60 + 50 },
    { name: "Period 3", startMinute: 9 * 60 + 50, endMinute: 10 * 60 + 30 },
    { name: "Period 4", startMinute: 10 * 60 + 30, endMinute: 11 * 60 + 10 },
    { name: "Lunch", startMinute: 11 * 60 + 10, endMinute: 12 * 60 },
    { name: "Period 5", startMinute: 12 * 60, endMinute: 12 * 60 + 40 },
  ];
  const periodIds = new Map<string, string>();
  for (const spec of periodSpecs) {
    const period = await prisma.timetablePeriod.upsert({
      where: { tenantId_name: { tenantId: tenant.id, name: spec.name } },
      update: { startMinute: spec.startMinute, endMinute: spec.endMinute },
      create: {
        tenantId: tenant.id,
        name: spec.name,
        startMinute: spec.startMinute,
        endMinute: spec.endMinute,
      },
    });
    periodIds.set(spec.name, period.id);
  }

  const gradeTwoId = classes.get("Grade 2");
  const week: Array<{ dayOfWeek: number; lessons: Array<[string, string]> }> = [
    {
      dayOfWeek: 1,
      lessons: [
        ["Period 1", "Mathematics"],
        ["Period 2", "English"],
        ["Period 3", "Kiswahili"],
        ["Period 4", "Science"],
        ["Period 5", "Social Studies"],
      ],
    },
    {
      dayOfWeek: 2,
      lessons: [
        ["Period 1", "English"],
        ["Period 2", "Mathematics"],
        ["Period 3", "CRE"],
        ["Period 4", "Kiswahili"],
        ["Period 5", "Creative Arts"],
      ],
    },
    {
      dayOfWeek: 3,
      lessons: [
        ["Period 1", "Science"],
        ["Period 2", "English"],
        ["Period 3", "Mathematics"],
        ["Period 4", "Social Studies"],
        ["Period 5", "Kiswahili"],
      ],
    },
    {
      dayOfWeek: 4,
      lessons: [
        ["Period 1", "Mathematics"],
        ["Period 2", "Kiswahili"],
        ["Period 3", "English"],
        ["Period 4", "Science"],
        ["Period 5", "CRE"],
      ],
    },
    {
      dayOfWeek: 5,
      lessons: [
        ["Period 1", "English"],
        ["Period 2", "Mathematics"],
        ["Period 3", "Creative Arts"],
        ["Period 4", "Social Studies"],
        ["Period 5", "Science"],
      ],
    },
  ];
  if (gradeTwoId) {
    for (const day of week) {
      for (const [periodName, subjectName] of day.lessons) {
        const periodId = periodIds.get(periodName);
        const subjectId = subjectIds.get(subjectName);
        if (!periodId || !subjectId) continue;
        await prisma.timetableSlot.upsert({
          where: {
            tenantId_academicYearId_schoolClassId_dayOfWeek_timetablePeriodId: {
              tenantId: tenant.id,
              academicYearId: year2026.id,
              schoolClassId: gradeTwoId,
              dayOfWeek: day.dayOfWeek,
              timetablePeriodId: periodId,
            },
          },
          update: { subjectId, teacherUserId: teacherId!, room: "Room 4" },
          create: {
            tenantId: tenant.id,
            academicYearId: year2026.id,
            schoolClassId: gradeTwoId,
            subjectId,
            timetablePeriodId: periodId,
            teacherUserId: teacherId!,
            dayOfWeek: day.dayOfWeek,
            room: "Room 4",
          },
        });
      }
    }
  }

  // ---- Capitation: rates and a demo disbursement -------------------------
  const capitationRates = [
    { level: "PP", amountCentsPerLearner: 170000 },
    { level: "PRIMARY", amountCentsPerLearner: 142000 },
    { level: "JSS", amountCentsPerLearner: 156000 },
    { level: "SECONDARY", amountCentsPerLearner: 223000 },
  ];
  for (const rate of capitationRates) {
    await prisma.capitationRate.upsert({
      where: {
        tenantId_academicYearId_level: {
          tenantId: tenant.id,
          academicYearId: year2026.id,
          level: rate.level,
        },
      },
      update: {
        amountCentsPerLearner: rate.amountCentsPerLearner,
        currency: tenant.currency,
        active: true,
      },
      create: {
        tenantId: tenant.id,
        academicYearId: year2026.id,
        level: rate.level,
        amountCentsPerLearner: rate.amountCentsPerLearner,
        currency: tenant.currency,
        active: true,
        notes: "Seeded demo rate",
        createdByUserId: adminId,
      },
    });
  }
  await prisma.capitationDisbursement.upsert({
    where: { tenantId_reference: { tenantId: tenant.id, reference: "MOE-CAP-2026-T1-001" } },
    update: {
      academicYearId: year2026.id,
      level: "PRIMARY",
      term: "TERM_1",
      amountCents: 1000000,
      receivedAt: new Date("2026-01-20T00:00:00Z"),
      recordedByUserId: adminId,
    },
    create: {
      tenantId: tenant.id,
      academicYearId: year2026.id,
      level: "PRIMARY",
      term: "TERM_1",
      amountCents: 1000000,
      currency: tenant.currency,
      reference: "MOE-CAP-2026-T1-001",
      receivedAt: new Date("2026-01-20T00:00:00Z"),
      source: "MOE_CAPITATION",
      notes: "Seeded Term 1 primary disbursement",
      recordedByUserId: adminId,
    },
  });

  // ---- Fees: fee structure, demo invoices and receipts -------------------
  const feeSpecs: Array<{ name: string; amountCents: number; all?: boolean; classNames?: string[] }> = [
    { name: "Tuition", amountCents: 8_000_00, classNames: ["PP1", "PP2"] },
    { name: "Tuition", amountCents: 12_000_00, classNames: ["Grade 1", "Grade 2", "Grade 3", "Grade 4", "Grade 5", "Grade 6"] },
    { name: "Tuition", amountCents: 18_000_00, classNames: ["Form 1", "Form 2"] },
    { name: "Lunch programme", amountCents: 6_000_00, all: true },
    { name: "Transport", amountCents: 4_000_00, all: true },
    { name: "Activity fund", amountCents: 1_500_00, all: true },
  ];

  const seededFeeItems: Array<{ id: string; name: string; amountCents: number; schoolClassId: string | null }> = [];
  let seededItems = 0;

  async function upsertFeeItem(name: string, amountCents: number, schoolClassId: string | null) {
    const existing = await prisma.feeItem.findFirst({
      where: { tenantId: tenant.id, academicYearId: year2026.id, name, schoolClassId },
      select: { id: true },
    });
    if (existing) {
      const updated = await prisma.feeItem.update({
        where: { id: existing.id },
        data: { amountCents, active: true },
      });
      seededFeeItems.push({ id: updated.id, name: updated.name, amountCents: updated.amountCents, schoolClassId: updated.schoolClassId });
    } else {
      const created = await prisma.feeItem.create({
        data: {
          tenantId: tenant.id,
          academicYearId: year2026.id,
          schoolClassId,
          name,
          amountCents,
          currency: "KES",
        },
      });
      seededFeeItems.push({ id: created.id, name: created.name, amountCents: created.amountCents, schoolClassId: created.schoolClassId });
    }
    seededItems += 1;
  }

  for (const spec of feeSpecs) {
    if (spec.all) {
      await upsertFeeItem(spec.name, spec.amountCents, null);
    } else {
      for (const className of spec.classNames ?? []) {
        const classId = classes.get(className);
        if (classId) await upsertFeeItem(spec.name, spec.amountCents, classId);
      }
    }
  }

  const activeStudents = await prisma.student.findMany({
    where: { tenantId: tenant.id, status: "active" },
    orderBy: { admissionNo: "asc" },
    select: { id: true, schoolClassId: true },
  });

  const existingInvoices = await prisma.invoice.count({ where: { tenantId: tenant.id } });
  if (existingInvoices === 0) {
    let seq = 0;
    for (const learner of activeStudents) {
      const applicable = seededFeeItems.filter(
        (item) => item.schoolClassId === null || item.schoolClassId === learner.schoolClassId,
      );
      if (applicable.length === 0) continue;
      const totalCents = applicable.reduce((sum, item) => sum + item.amountCents, 0);
      seq += 1;
      await prisma.invoice.create({
        data: {
          tenantId: tenant.id,
          studentId: learner.id,
          academicYearId: year2026.id,
          invoiceNo: `INV-2026-${String(seq).padStart(5, "0")}`,
          status: "ISSUED",
          totalCents,
          paidCents: 0,
          currency: "KES",
          dueDate: new Date("2026-02-05T00:00:00Z"),
          issuedAt: new Date("2026-01-05T00:00:00Z"),
          notes: "Term 1 2026 fees",
          lines: {
            create: applicable.map((item) => ({
              feeItemId: item.id,
              description: item.name,
              quantity: 1,
              amountCents: item.amountCents,
            })),
          },
        },
      });
    }
  }

  const existingPayments = await prisma.payment.count({ where: { tenantId: tenant.id } });
  if (existingPayments === 0) {
    const invoiceList = await prisma.invoice.findMany({
      where: { tenantId: tenant.id },
      orderBy: { invoiceNo: "asc" },
      take: 3,
    });
    const demos = [
      { index: 0, full: true, method: "MPESA", reference: "QK12345678" },
      { index: 1, full: false, method: "CASH", reference: null },
      { index: 2, full: true, method: "BANK", reference: "BANK-2026-0042" },
    ];
    let receiptSeq = 0;
    for (const demo of demos) {
      const invoice = invoiceList[demo.index];
      if (!invoice) continue;
      const amountCents = demo.full
        ? invoice.totalCents
        : Math.min(invoice.totalCents, 10_000_00);
      if (amountCents <= 0) continue;
      receiptSeq += 1;
      const paidCents = invoice.paidCents + amountCents;
      await prisma.payment.create({
        data: {
          tenantId: tenant.id,
          studentId: invoice.studentId,
          invoiceId: invoice.id,
          receiptNo: `RCT-2026-${String(receiptSeq).padStart(5, "0")}`,
          amountCents,
          currency: invoice.currency,
          method: demo.method,
          reference: demo.reference,
          paidAt: new Date("2026-01-12T00:00:00Z"),
          notes: "Seeded demo payment",
        },
      });
      await prisma.invoice.update({
        where: { id: invoice.id },
        data: {
          paidCents,
          status: paidCents >= invoice.totalCents ? "PAID" : "PARTIAL",
        },
      });
    }
  }

  const mpesaDemos = [
    {
      transId: "SEEDQK0001",
      amountCents: 45_000_00,
      accountReference: "KIA-2026-003",
      msisdn: "+254712345002",
      transTime: "20260112091500",
      matchNote: "No single open invoice could absorb this amount.",
    },
    {
      transId: "SEEDQK0002",
      amountCents: 5_000_00,
      accountReference: "FEE-2026-TERM1",
      msisdn: "+254712345009",
      transTime: "20260112101500",
      matchNote: "Reference does not match any learner or invoice.",
    },
  ];

  for (const demo of mpesaDemos) {
    const existing = await prisma.mpesaTransaction.findFirst({
      where: { tenantId: tenant.id, transId: demo.transId },
      select: { id: true },
    });
    if (!existing) {
      await prisma.mpesaTransaction.create({
        data: { tenantId: tenant.id, currency: "KES", ...demo },
      });
    }
  }

  const seededMpesaPayment = await prisma.payment.findFirst({
    where: { tenantId: tenant.id, reference: "QK12345678" },
    select: { id: true, amountCents: true, createdAt: true },
  });
  if (seededMpesaPayment) {
    const existing = await prisma.mpesaTransaction.findFirst({
      where: { tenantId: tenant.id, transId: "QK12345678" },
      select: { id: true },
    });
    if (!existing) {
      await prisma.mpesaTransaction.create({
        data: {
          tenantId: tenant.id,
          transId: "QK12345678",
          amountCents: seededMpesaPayment.amountCents,
          currency: "KES",
          accountReference: "KIA-2026-001",
          msisdn: "+254712345001",
          transTime: "20260112083000",
          status: "MATCHED",
          paymentId: seededMpesaPayment.id,
          matchedAt: new Date("2026-01-12T08:31:00Z"),
          rawPayload: JSON.stringify({ TransID: "QK12345678", TransAmount: "auto", BillRefNumber: "KIA-2026-001" }),
        },
      });
    }
  }

  const platformAuthorId = staffIds.get("super@macrobay.app") ?? null;
  const posts = [
    {
      slug: "version-your-timetable-by-academic-year",
      title: "Why every school should version its timetable by academic year",
      category: "Timetable",
      excerpt:
        "A timetable is not one document for all time. Versioning it by academic year keeps this term's lessons clean and last year's history intact.",
      publishedAt: new Date("2026-11-18T08:00:00Z"),
      body: [
        "Most schools keep one timetable and overwrite it each January. By the time a parent asks about last year's lessons, the evidence is gone.",
        "",
        "## Treat the timetable as history",
        "",
        "Every lesson belongs to an academic year. That single rule gives you three useful things:",
        "",
        "- A parent can see the current week without seeing next year's draft.",
        "- A teacher's load can be compared term by term.",
        "- A clash can be checked inside the right year instead of against every lesson ever saved.",
        "",
        "## Clashes are cheaper to prevent",
        "",
        "When a lesson is saved, the system should refuse it if the class already has a subject in that period, or the teacher is already booked. Catching it at entry is much cheaper than rebuilding the timetable in week three.",
        "",
        "> The best timetable is the one nobody has to fix after the term starts.",
        "",
        "Versioning is not bureaucracy. It is the difference between a live document and a document that quietly lies.",
      ].join("\n"),
    },
    {
      slug: "mpesa-reconciliation-without-the-monday-pile-up",
      title: "M-Pesa reconciliation without the Monday morning pile-up",
      category: "Fees",
      excerpt:
        "A payment is only useful when it lands on the right learner. Here is the matching habit that keeps the fees office calm.",
      publishedAt: new Date("2026-10-07T08:00:00Z"),
      body: [
        "The money arrives all weekend. The statements are due on Monday. The gap between those two facts is where fee offices lose their mornings.",
        "",
        "## Match the receipt, not the amount",
        "",
        "Two parents can pay the same amount in the same minute. The receipt number, the account reference and the phone number are what tell you who paid.",
        "",
        "A good reconciliation view should show:",
        "",
        "- The M-Pesa receipt and the amount.",
        "- The learner or invoice suggested by the reference.",
        "- A clear unmatched state when nothing fits.",
        "- An audit trail for every manual match.",
        "",
        "## Keep capitation separate",
        "",
        "Government capitation is not a parent payment. It should never reduce a guardian balance or be counted as fee income. Keeping the two ledgers apart prevents a whole class of month-end errors.",
        "",
        "The goal is simple: by the time the office opens, the weekend is already reconciled.",
      ].join("\n"),
    },
    {
      slug: "the-register-closes-before-the-bell",
      title: "The register closes before the bell",
      category: "Operations",
      excerpt:
        "One register per class per day, corrected in place, is worth more than a perfect spreadsheet that nobody trusts.",
      publishedAt: new Date("2026-09-16T08:00:00Z"),
      body: [
        "Attendance data is only useful if staff trust it. That trust comes from a simple rule: one register per class per day.",
        "",
        "## Correction, not duplication",
        "",
        "If a learner was marked absent and arrives at 9am, the same day's row should change. A second row creates a small argument that becomes a large report.",
        "",
        "## What the office actually needs",
        "",
        "- A class list with present, absent, late and excused.",
        "- A note for the exceptions.",
        "- A same-day summary by class and by school.",
        "- A parent view that shows the learner's own record only.",
        "",
        "The register does not need to be complicated. It needs to be finished before the bell.",
      ].join("\n"),
    },
    {
      slug: "what-tenant-isolation-means-for-school-data",
      title: "What tenant isolation actually means for school data",
      category: "Security",
      excerpt:
        "A subdomain is not a security boundary on its own. The boundary is every query that refuses to run without the school's id.",
      publishedAt: new Date("2026-08-05T08:00:00Z"),
      body: [
        "Every school gets a subdomain. That is convenient, but it is not what keeps one school's learners out of another school's screens.",
        "",
        "## Resolve the school once",
        "",
        "The tenant should be resolved from the host on the server. Never from a hidden form field, a request header the client can set, or a query string the user can edit.",
        "",
        "## Carry the id into every query",
        "",
        "A learner lookup is not `findUnique(id)`. It is `findFirst(id, tenantId)`. The same is true for invoices, payments, attendance rows, messages and audit entries.",
        "",
        "- A guessed id from another school returns nothing.",
        "- A forged header is overwritten before it reaches the app.",
        "- A parent session is bound to one school and one family.",
        "",
        "> Isolation is not a settings page. It is the shape of the queries.",
        "",
        "That is the standard to hold every new module to.",
      ].join("\n"),
    },
    {
      slug: "a-calmer-admissions-week",
      title: "A calmer admissions week: five records you should never retype",
      category: "Schools",
      excerpt:
        "Admissions creates the data every other office depends on. Get the learner, guardian and class links right once.",
      publishedAt: new Date("2026-07-22T08:00:00Z"),
      body: [
        "Admissions week is a stress test for every school. The queue is long, the forms are handwritten and every office wants a copy.",
        "",
        "## Enter it once",
        "",
        "The learner record should be the source of the admission number, the class, the guardians and the fee account. Everything else should point back to it.",
        "",
        "Five things worth getting right on day one:",
        "",
        "1. A unique admission number.",
        "2. The learner's current class and academic year.",
        "3. At least one guardian with a phone number.",
        "4. The relationship and primary contact flag.",
        "5. The fee items that apply to that learner.",
        "",
        "When those are correct, invoices, registers and the parent portal all start from the same truth. When they are wrong, every office spends the term correcting its own copy.",
      ].join("\n"),
    },
  ];

  const blogCovers: Record<string, { url: string; alt: string }> = {
    Fees: {
      url: "/blog/covers/fees.svg",
      alt: "Illustration: receipts, balances and calmer Mondays",
    },
    Operations: {
      url: "/blog/covers/operations.svg",
      alt: "Illustration: the register closes before the bell",
    },
    Security: {
      url: "/blog/covers/security.svg",
      alt: "Illustration: isolation is the shape of the queries",
    },
    Timetable: {
      url: "/blog/covers/timetable.svg",
      alt: "Illustration: version the timetable by academic year",
    },
    Schools: {
      url: "/blog/covers/schools.svg",
      alt: "Illustration: records you should never retype",
    },
    Product: {
      url: "/blog/covers/product.svg",
      alt: "Illustration: notes from building the system",
    },
  };

  for (const post of posts) {
    const cover = blogCovers[post.category] ?? blogCovers.Product;
    await prisma.blogPost.upsert({
      where: { slug: post.slug },
      update: {
        title: post.title,
        excerpt: post.excerpt,
        body: post.body,
        category: post.category,
        status: "PUBLISHED",
        publishedAt: post.publishedAt,
        authorUserId: platformAuthorId,
        coverImageUrl: cover.url,
        coverImageAlt: cover.alt,
      },
      create: {
        slug: post.slug,
        title: post.title,
        excerpt: post.excerpt,
        body: post.body,
        category: post.category,
        status: "PUBLISHED",
        publishedAt: post.publishedAt,
        authorUserId: platformAuthorId,
        coverImageUrl: cover.url,
        coverImageAlt: cover.alt,
      },
    });
  }

  const auditCount = await prisma.auditLog.count({ where: { tenantId: tenant.id } });
  if (auditCount === 0) {
    await prisma.auditLog.create({
      data: {
        tenantId: tenant.id,
        action: "system.seed",
        entityType: "Tenant",
        entityId: tenant.id,
        summary: "Demo data seeded",
      },
    });
  }

  const [studentCount, guardianCount, staffCount, feeItemCount, invoiceCount, paymentCount, mpesaCount, attendanceCount, capitationRateCount, capitationDisbursementCount, subjectCount, periodCount, slotCount, blogCount] = await Promise.all([
    prisma.student.count({ where: { tenantId: tenant.id } }),
    prisma.guardian.count({ where: { tenantId: tenant.id } }),
    prisma.membership.count({ where: { tenantId: tenant.id } }),
    prisma.feeItem.count({ where: { tenantId: tenant.id } }),
    prisma.invoice.count({ where: { tenantId: tenant.id } }),
    prisma.payment.count({ where: { tenantId: tenant.id } }),
    prisma.mpesaTransaction.count({ where: { tenantId: tenant.id } }),
    prisma.attendance.count({ where: { tenantId: tenant.id } }),
    prisma.capitationRate.count({ where: { tenantId: tenant.id } }),
    prisma.capitationDisbursement.count({ where: { tenantId: tenant.id } }),
    prisma.subject.count({ where: { tenantId: tenant.id } }),
    prisma.timetablePeriod.count({ where: { tenantId: tenant.id } }),
    prisma.timetableSlot.count({ where: { tenantId: tenant.id } }),
    prisma.blogPost.count(),
  ]);

  console.log(
    `Seeded ${tenant.name}: ${studentCount} students, ${guardianCount} guardians, ${staffCount} staff.`,
  );
  console.log(
    `Fees: ${feeItemCount} fee items (${seededItems} upserted), ${invoiceCount} invoices, ${paymentCount} payments, ${mpesaCount} M-Pesa receipts.`,
  );
  console.log(`Attendance: ${attendanceCount} daily learner records.`);
  console.log(
    `Timetable: ${subjectCount} subjects, ${periodCount} periods, ${slotCount} weekly lessons.`,
  );
  console.log(
    `Capitation: ${capitationRateCount} rate${capitationRateCount === 1 ? "" : "s"}, ${capitationDisbursementCount} disbursement${capitationDisbursementCount === 1 ? "" : "s"}.`,
  );
  console.log(`Blog: ${blogCount} platform post${blogCount === 1 ? "" : "s"}.`);
  console.log(`Dev password for seeded accounts: ${SEED_PASSWORD}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
