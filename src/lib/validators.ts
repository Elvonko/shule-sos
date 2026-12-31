import { z } from "zod";
import { ATTENDANCE_STATUSES } from "./attendance";
import { BLOG_CATEGORIES, BLOG_STATUSES } from "./blog";
import { isSafeImageUrl } from "./blog-images";
import { CAPITATION_LEVELS, CAPITATION_TERMS, SCHOOL_CATEGORIES } from "./capitation";
import { isValidDateKey } from "./dates";
import { isTimetableDay, parseTimeToMinutes } from "./timetable";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((value) => (value ? value : undefined));

const optionalId = z
  .string()
  .trim()
  .max(40)
  .optional()
  .transform((value) => (value ? value : undefined));

export const loginSchema = z.object({
  email: z.email("Enter a valid email address.").max(254).transform((v) => v.toLowerCase()),
  password: z.string().min(1, "Enter your password.").max(128),
  next: z.string().max(200).optional(),
});

export const blogPostSchema = z.object({
  title: z.string().trim().min(3, "Add a title.").max(140),
  slug: z
    .string()
    .trim()
    .max(140)
    .optional()
    .transform((value) => (value ? value : undefined))
    .refine(
      (value) => value === undefined || /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value),
      "Use lowercase letters, numbers and hyphens.",
    ),
  category: z.enum(BLOG_CATEGORIES, { message: "Choose a category." }),
  excerpt: z.string().trim().min(20, "Write a short excerpt.").max(240),
  body: z.string().trim().min(50, "Write at least a short post.").max(20_000),
  coverImageUrl: z
    .string()
    .trim()
    .max(300)
    .optional()
    .transform((value) => (value ? value : undefined))
    .refine(
      (value) => value === undefined || isSafeImageUrl(value),
      "Upload a cover image instead of linking to another site.",
    ),
  coverImageAlt: optionalText(180),
  status: z.enum(BLOG_STATUSES, { message: "Choose a status." }),
});

export const marketingLeadSchema = z.object({
  firstName: z.string().trim().min(1, "First name is required.").max(80),
  lastName: z.string().trim().min(1, "Last name is required.").max(80),
  email: z.email("Enter a valid email address.").max(254).transform((v) => v.toLowerCase()),
  phone: z
    .union([
      z.literal(""),
      z
        .string()
        .trim()
        .max(20)
        .regex(/^\+?[0-9][0-9 ()-]{5,18}$/, "Enter a valid phone number."),
    ])
    .optional()
    .transform((value) => (value ? value : undefined)),
  school: z.string().trim().min(2, "Tell us the school name.").max(120),
  learners: optionalText(20).optional(),
  message: z
    .string()
    .trim()
    .min(10, "Tell us a little about what you need.")
    .max(2000, "Keep it under 2000 characters."),
});

export const studentSchema = z.object({
  admissionNo: z
    .string()
    .trim()
    .min(1, "Admission number is required.")
    .max(24)
    .regex(/^[A-Za-z0-9][A-Za-z0-9/_-]*$/, "Letters, numbers, slash, dash and underscore only."),
  firstName: z.string().trim().min(1, "First name is required.").max(80),
  middleName: optionalText(80),
  lastName: z.string().trim().min(1, "Last name is required.").max(80),
  gender: z.enum(["MALE", "FEMALE", "OTHER"], { message: "Choose a gender." }),
  dateOfBirth: z
    .string()
    .trim()
    .optional()
    .transform((value) => (value ? new Date(`${value}T00:00:00Z`) : null))
    .refine((date) => date === null || !Number.isNaN(date.getTime()), "Invalid date.")
    .refine((date) => date === null || date.getTime() <= Date.now(), "Date cannot be in the future."),
  status: z.enum(["active", "inactive", "graduated", "transferred"]).default("active"),
  campusId: optionalId,
  schoolClassId: optionalId,
  academicYearId: optionalId,
  notes: optionalText(1000),
});

export const guardianSchema = z.object({
  firstName: z.string().trim().min(1, "First name is required.").max(80),
  lastName: z.string().trim().min(1, "Last name is required.").max(80),
  phone: z
    .string()
    .trim()
    .min(7, "Enter a phone number.")
    .max(20)
    .regex(/^\+?[0-9][0-9 ()-]{5,18}$/, "Enter a valid phone number."),
  email: z
    .union([
      z.literal(""),
      z.email("Enter a valid email address.").max(254).transform((v) => v.toLowerCase()),
    ])
    .optional()
    .transform((value) => (value ? value : undefined)),
  nationalId: optionalText(20),
  address: optionalText(200),
  occupation: optionalText(80),
});

export const linkGuardianSchema = z.object({
  studentId: z.string().trim().min(1),
  guardianId: z.string().trim().min(1),
  relationship: z.enum(["MOTHER", "FATHER", "GUARDIAN", "SPONSOR", "OTHER"]),
  isPrimary: z.coerce.boolean().default(false),
});

export const studentListQuery = z.object({
  q: z.string().trim().max(80).optional().default(""),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
});

const moneyAmount = z
  .string()
  .trim()
  .min(1, "Amount is required.")
  .regex(/^\d+(\.\d{1,2})?$/, "Enter a valid amount (e.g. 12500 or 12500.00).")
  .transform((value) => {
    const [whole, fraction = ""] = value.split(".");
    return Number(whole) * 100 + Number(fraction.padEnd(2, "0").slice(0, 2));
  })
  .refine((cents) => cents > 0, "Amount must be greater than zero.")
  .refine((cents) => cents <= 100_000_000_00, "Amount is too large.");

export const feeItemSchema = z.object({
  name: z.string().trim().min(1, "Name is required.").max(80),
  amount: moneyAmount,
  currency: z.string().trim().length(3).default("KES").transform((v) => v.toUpperCase()),
  academicYearId: optionalId,
  schoolClassId: optionalId,
});

export const invoiceSchema = z.object({
  studentId: z.string().trim().min(1, "Choose a student."),
  academicYearId: optionalId,
  dueDate: z
    .string()
    .trim()
    .optional()
    .transform((value) => (value ? new Date(`${value}T00:00:00Z`) : null))
    .refine((date) => date === null || !Number.isNaN(date.getTime()), "Invalid due date."),
  notes: optionalText(1000),
  feeItemIds: z.array(z.string().trim().min(1)).max(50).default([]),
  customDescription: optionalText(120),
  customAmount: z
    .string()
    .trim()
    .optional()
    .transform((value) => {
      if (!value) return null;
      if (!/^\d+(\.\d{1,2})?$/.test(value)) return NaN;
      const [whole, fraction = ""] = value.split(".");
      return Number(whole) * 100 + Number(fraction.padEnd(2, "0").slice(0, 2));
    })
    .refine((v) => v === null || (!Number.isNaN(v) && v > 0 && v <= 100_000_000_00), "Enter a valid amount."),
}).superRefine((value, ctx) => {
  const hasItems = value.feeItemIds.length > 0;
  const hasCustom = !!value.customDescription && value.customAmount !== null;
  const customPartial = !!value.customDescription !== (value.customAmount !== null);
  if (customPartial) {
    ctx.addIssue({
      code: "custom",
      message: "Enter both a custom description and amount, or leave both blank.",
      path: ["customDescription"],
    });
  }
  if (!hasItems && !hasCustom) {
    ctx.addIssue({
      code: "custom",
      message: "Select at least one fee item or add a custom line.",
      path: ["feeItemIds"],
    });
  }
});

export const paymentSchema = z.object({
  studentId: z.string().trim().min(1, "Student is required."),
  invoiceId: optionalId,
  amount: moneyAmount,
  method: z.enum(["CASH", "MPESA", "BANK", "CHEQUE", "OTHER"], { message: "Choose a payment method." }),
  reference: optionalText(60),
  paidAt: z
    .string()
    .trim()
    .optional()
    .transform((value) => (value ? new Date(`${value}T00:00:00Z`) : null))
    .refine((date) => date === null || !Number.isNaN(date.getTime()), "Invalid date.")
    .refine((date) => date === null || date.getTime() <= Date.now() + 24 * 60 * 60_000, "Payment date cannot be far in the future."),
  notes: optionalText(500),
});

export const mpesaMatchSchema = z.object({
  transactionId: z.string().trim().min(1),
  studentId: z.string().trim().min(1, "Choose a student."),
  invoiceId: z.string().trim().min(1, "Choose an invoice."),
});

export const mpesaIgnoreSchema = z.object({
  transactionId: z.string().trim().min(1),
  reason: z.string().trim().min(3, "Give a short reason.").max(200),
});

export const mpesaReverseSchema = z.object({
  transactionId: z.string().trim().min(1),
  reason: z.string().trim().min(3, "Give a short reason.").max(200),
});

export const mpesaStkSchema = z.object({
  studentId: z.string().trim().min(1, "Choose a student."),
  invoiceId: z.string().trim().min(1, "Choose an invoice."),
  phone: z.string().trim().regex(/^(?:\+?254|0)7\d{8}$|^(?:\+?254|0)1\d{8}$/),
  amount: moneyAmount,
});

export const createSchoolSchema = z.object({
  name: z.string().trim().min(2).max(120),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9][a-z0-9-]{0,38}[a-z0-9]$/, "Use 2–40 lowercase letters, numbers or hyphens."),
  motto: z.string().trim().max(180).optional().default(""),
  country: z.string().trim().length(2).default("KE").transform((value) => value.toUpperCase()),
  currency: z.string().trim().length(3).default("KES").transform((value) => value.toUpperCase()),
  timezone: z.string().trim().min(3).max(80).default("Africa/Nairobi"),
  schoolCategory: z.enum(["PUBLIC", "PRIVATE"]),
  campusName: z.string().trim().max(120).optional().default(""),
  academicYearName: z.string().trim().max(80).optional().default(""),
  academicYearStart: z
    .string()
    .trim()
    .optional()
    .transform((value) => (value ? new Date(`${value}T00:00:00Z`) : undefined))
    .refine((value) => value === undefined || !Number.isNaN(value.getTime()), "Invalid start date."),
  academicYearEnd: z
    .string()
    .trim()
    .optional()
    .transform((value) => (value ? new Date(`${value}T00:00:00Z`) : undefined))
    .refine((value) => value === undefined || !Number.isNaN(value.getTime()), "Invalid end date."),
  adminEmail: z.email().max(254).transform((value) => value.toLowerCase()),
  adminPassword: z.string().min(12).max(128),
  adminFirstName: z.string().trim().min(1).max(80),
  adminLastName: z.string().trim().min(1).max(80),
  onboarderId: z.string().trim().optional().default(""),
  commission: z.union([z.literal("").transform(() => 0), moneyAmount]).optional().default(0),
}).refine(
  (value) =>
    !value.academicYearStart ||
    !value.academicYearEnd ||
    value.academicYearEnd > value.academicYearStart,
  { message: "The academic year end must be after the start.", path: ["academicYearEnd"] },
);

export const schoolStatusSchema = z.object({
  tenantId: z.string().trim().min(1),
  status: z.enum(["active", "suspended"]),
});

export const schoolFeatureSchema = z.object({
  tenantId: z.string().trim().min(1),
  feature: z.enum(["students", "attendance", "timetable", "guardians", "fees", "capitation", "messages"]),
  enabled: z.preprocess((value) => value === "1" || value === true, z.boolean()),
});

export const schoolMpesaSchema = z.object({
  enabled: z.preprocess((value) => value === "1" || value === true, z.boolean()),
  shortCode: z
    .string()
    .trim()
    .regex(/^\d{5,7}$/, "Enter a valid PayBill or BuyGoods number."),
  consumerKey: z.string().trim().max(200).optional().default(""),
  consumerSecret: z.string().trim().max(200).optional().default(""),
  passkey: z.string().trim().max(200).optional().default(""),
}).refine(
  (value) => !value.enabled || (
    value.consumerKey.length > 0 &&
    value.consumerSecret.length > 0 &&
    value.passkey.length > 0
  ),
  { message: "Consumer key, consumer secret and passkey are required when M-Pesa is enabled.", path: ["passkey"] },
);

export const createOnboarderSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.email().max(254).transform((value) => value.toLowerCase()),
  phone: z.string().trim().max(20).optional().default(""),
  defaultCommission: moneyAmount,
  currency: z.string().trim().length(3).default("KES").transform((value) => value.toUpperCase()),
});

export const schoolCommissionSchema = z.object({
  onboarderId: z.string().trim().optional().default(""),
  commission: z.union([z.literal("").transform(() => 0), moneyAmount]).optional().default(0),
});

export const commissionStatusSchema = z.object({
  commissionId: z.string().trim().min(1),
  status: z.enum(["PENDING", "PAYABLE", "PAID", "VOID"]),
  paidReference: z.string().trim().max(120).optional().default(""),
  notes: z.string().trim().max(500).optional().default(""),
});

export const guardianInviteSchema = z.object({
  guardianId: z.string().trim().min(1),
  email: z.email("Enter a valid email address.").max(254).transform((v) => v.toLowerCase()),
});

export const acceptInviteSchema = z
  .object({
    token: z.string().trim().min(20, "This invite link is incomplete.").max(200),
    password: z.string().min(1, "Choose a password.").max(128),
    confirmPassword: z.string().min(1, "Repeat the password.").max(128),
  })
  .refine((value) => value.password === value.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  });

export const guardianMessagingPreferencesSchema = z.object({
  smsOptOut: z.preprocess((value) => value === "1" || value === true, z.boolean()),
  whatsappOptOut: z.preprocess((value) => value === "1" || value === true, z.boolean()),
});

export const whatsappTemplateSchema = z
  .object({
    name: z
      .string()
      .trim()
      .toLowerCase()
      .min(1, "Add the template name from Meta or Twilio.")
      .max(120)
      .regex(/^[a-z0-9_]+$/, "Use lowercase letters, numbers and underscores."),
    language: z
      .string()
      .trim()
      .min(2, "Add the template language code.")
      .max(15)
      .regex(/^[a-z]{2,3}(?:_[A-Z]{2})?$/, "Use a code such as en_US or sw."),
    category: z.enum(["UTILITY", "MARKETING", "AUTHENTICATION"], {
      message: "Choose the approved template category.",
    }),
    bodyPreview: z
      .string()
      .trim()
      .min(10, "Add the approved template body so staff can recognise it.")
      .max(1024),
    parameterLabels: z.string().trim().max(1000).optional().default(""),
    contentSid: z
      .string()
      .trim()
      .max(80)
      .optional()
      .default("")
      .refine(
        (value) => value === "" || /^HX[a-zA-Z0-9]{10,}$/.test(value),
        "A Twilio ContentSid starts with HX.",
      ),
  })
  .superRefine((value, ctx) => {
    const labels = value.parameterLabels
      .split(/\r?\n/)
      .map((label) => label.trim())
      .filter(Boolean);
    if (labels.length > 10) {
      ctx.addIssue({
        code: "custom",
        message: "Use at most ten body parameters.",
        path: ["parameterLabels"],
      });
    }
    if (labels.some((label) => label.length > 80)) {
      ctx.addIssue({
        code: "custom",
        message: "Keep each parameter label under 80 characters.",
        path: ["parameterLabels"],
      });
    }
  });

export const messageSchema = z
  .object({
    title: z.string().trim().min(3, "Add a title.").max(120),
    body: z.string().trim().min(10, "Write the message body.").max(4000),
    audience: z.enum(["ALL", "CLASS", "STUDENT"], { message: "Choose an audience." }),
    schoolClassId: optionalId,
    studentId: optionalId,
    sendSms: z.preprocess((value) => value === "1" || value === true, z.boolean()),
    sendWhatsapp: z.preprocess((value) => value === "1" || value === true, z.boolean()),
    whatsappTemplateId: optionalId,
    whatsappTemplateParams: z
      .string()
      .trim()
      .max(12_000)
      .optional()
      .default("[]")
      .refine((value) => {
        try {
          const parsed: unknown = JSON.parse(value);
          return (
            Array.isArray(parsed) &&
            parsed.length <= 10 &&
            parsed.every((item) => typeof item === "string")
          );
        } catch {
          return false;
        }
      }, "WhatsApp template parameters are invalid."),
  })
  .superRefine((value, ctx) => {
    if (value.audience === "CLASS" && !value.schoolClassId) {
      ctx.addIssue({ code: "custom", message: "Choose a class.", path: ["schoolClassId"] });
    }
    if (value.audience === "STUDENT" && !value.studentId) {
      ctx.addIssue({ code: "custom", message: "Choose a learner.", path: ["studentId"] });
    }
    if (value.audience === "ALL" && (value.schoolClassId || value.studentId)) {
      ctx.addIssue({ code: "custom", message: "An all-school message has no class or learner.", path: ["audience"] });
    }

    if (value.sendWhatsapp && value.whatsappTemplateId) {
      const params: string[] = JSON.parse(value.whatsappTemplateParams);
      if (params.some((param) => !param.trim())) {
        ctx.addIssue({
          code: "custom",
          message: "Fill every WhatsApp template parameter.",
          path: ["whatsappTemplateParams"],
        });
      }
      if (params.some((param) => Array.from(param).length > 1024)) {
        ctx.addIssue({
          code: "custom",
          message: "Keep each WhatsApp template parameter under 1024 characters.",
          path: ["whatsappTemplateParams"],
        });
      }
    }
  });

export const messageRejectSchema = z.object({
  messageId: z.string().trim().min(1),
  reason: z.string().trim().min(3, "Give a short reason.").max(300),
});

export const attendanceEntrySchema = z.object({
  studentId: z.string().trim().min(1),
  status: z.enum(ATTENDANCE_STATUSES, { message: "Choose an attendance status." }),
  note: optionalText(200).optional(),
});

export const attendanceRegisterSchema = z
  .object({
    schoolClassId: z.string().trim().min(1, "Choose a class."),
    date: z
      .string()
      .trim()
      .refine((value) => isValidDateKey(value), "Choose a valid date."),
    entries: z
      .array(attendanceEntrySchema)
      .min(1, "Mark at least one learner.")
      .max(200, "Too many learners in one register."),
  })
  .superRefine((value, ctx) => {
    const seen = new Set<string>();
    for (const entry of value.entries) {
      if (seen.has(entry.studentId)) {
        ctx.addIssue({
          code: "custom",
          message: "Each learner can only appear once.",
          path: ["entries"],
        });
        return;
      }
      seen.add(entry.studentId);
    }
  });

export type AttendanceRegisterInput = z.infer<typeof attendanceRegisterSchema>;

export const capitationRateSchema = z.object({
  academicYearId: z.string().trim().min(1, "Choose an academic year."),
  level: z.enum(CAPITATION_LEVELS, { message: "Choose a level." }),
  amount: moneyAmount,
  notes: optionalText(300).optional(),
});

export const capitationDisbursementSchema = z.object({
  academicYearId: z.string().trim().min(1, "Choose an academic year."),
  level: z.enum(CAPITATION_LEVELS, { message: "Choose a level." }),
  term: z.enum(CAPITATION_TERMS, { message: "Choose a term." }).optional(),
  amount: moneyAmount,
  receivedAt: z
    .string()
    .trim()
    .refine((value) => isValidDateKey(value), "Choose a valid date."),
  reference: z
    .string()
    .trim()
    .min(3, "Enter the bank or government reference.")
    .max(80)
    .transform((value) => value.toUpperCase()),
  notes: optionalText(300).optional(),
});

export const schoolCategorySchema = z.object({
  schoolCategory: z.enum(SCHOOL_CATEGORIES, { message: "Choose a school category." }),
});

export const subjectSchema = z.object({
  name: z.string().trim().min(1, "Subject name is required.").max(60),
  code: optionalText(12).optional(),
});

export const timetablePeriodSchema = z
  .object({
    name: z.string().trim().min(1, "Period name is required.").max(40),
    startTime: z
      .string()
      .trim()
      .refine((value) => parseTimeToMinutes(value) !== null, "Use a 24-hour time such as 08:00."),
    endTime: z
      .string()
      .trim()
      .refine((value) => parseTimeToMinutes(value) !== null, "Use a 24-hour time such as 08:40."),
  })
  .superRefine((value, ctx) => {
    const start = parseTimeToMinutes(value.startTime);
    const end = parseTimeToMinutes(value.endTime);
    if (start !== null && end !== null && end <= start) {
      ctx.addIssue({
        code: "custom",
        message: "The end time must be after the start time.",
        path: ["endTime"],
      });
    }
  });

export const timetableSlotSchema = z.object({
  academicYearId: z.string().trim().min(1, "Choose an academic year."),
  schoolClassId: z.string().trim().min(1, "Choose a class."),
  subjectId: z.string().trim().min(1, "Choose a subject."),
  timetablePeriodId: z.string().trim().min(1, "Choose a period."),
  teacherUserId: optionalId.optional(),
  dayOfWeek: z.coerce
    .number()
    .int()
    .refine((value) => isTimetableDay(value), "Choose a school day."),
  room: optionalText(30).optional(),
});

export type CapitationRateInput = z.infer<typeof capitationRateSchema>;
export type CapitationDisbursementInput = z.infer<typeof capitationDisbursementSchema>;
export type SubjectInput = z.infer<typeof subjectSchema>;
export type TimetablePeriodInput = z.infer<typeof timetablePeriodSchema>;
export type TimetableSlotInput = z.infer<typeof timetableSlotSchema>;

export type MessageInput = z.infer<typeof messageSchema>;
export type BlogPostInput = z.infer<typeof blogPostSchema>;

export type StudentInput = z.infer<typeof studentSchema>;
export type GuardianInput = z.infer<typeof guardianSchema>;
export type FeeItemInput = z.infer<typeof feeItemSchema> & { amountCents: number; currency: string };
export type InvoiceInput = {
  studentId: string;
  academicYearId?: string;
  dueDate?: Date | null;
  notes?: string;
  currency: string;
  lines: Array<{ feeItemId?: string; description: string; quantity: number; amountCents: number }>;
};
export type PaymentInput = {
  studentId: string;
  invoiceId?: string;
  amountCents: number;
  currency: string;
  method: string;
  reference?: string;
  paidAt?: Date | null;
  notes?: string;
};
