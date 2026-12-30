"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireSession } from "@/lib/auth";
import { can, type Permission } from "@/lib/rbac";
import { rateLimit, RATE_LIMITS } from "@/lib/rate-limit";
import { getClientIp, getUserAgent } from "@/lib/request";
import { audit } from "@/lib/audit";
import { createStudent, importStudentsFromCsv, updateStudent } from "@/lib/repositories/students";
import { linkGuardian, unlinkGuardian } from "@/lib/repositories/guardians";
import { linkGuardianSchema, studentSchema } from "@/lib/validators";
import { parseCsv } from "@/lib/csv";
import type { FormState } from "@/lib/forms";

async function contextFor(permission: Permission) {
  const context = await requireSession();
  if (!can(context.session.role, permission)) return null;
  return context;
}

function writeLimited(userId: string): boolean {
  return rateLimit(
    `write:${userId}`,
    RATE_LIMITS.writePerUser.limit,
    RATE_LIMITS.writePerUser.windowMs,
  ).ok;
}

function invalid(error: z.ZodError): FormState {
  return {
    error: "Please fix the highlighted fields.",
    fieldErrors: z.flattenError(error).fieldErrors as Record<string, string[]>,
  };
}

function safeMessage(error: unknown): string {
  if (error instanceof Error) {
    if (error.message.includes("Unique constraint")) {
      return "That admission number or value is already in use.";
    }
    if (
      error.message.startsWith("Admission number") ||
      error.message.startsWith("Student not found") ||
      error.message === "Campus not found." ||
      error.message === "Class not found." ||
      error.message === "Academic year not found."
    ) {
      return error.message;
    }
  }
  console.error("[students] action failed", error);
  return "Could not save. Try again.";
}

export async function createStudentAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const context = await contextFor("students:write");
  if (!context) return { error: "You do not have permission to add students." };
  if (!writeLimited(context.session.user.id)) {
    return { error: "Too many changes in a short time. Wait a minute and try again." };
  }

  const parsed = studentSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error);

  let studentId: string;
  try {
    const student = await createStudent(context.tenant.id, parsed.data);
    studentId = student.id;
    await audit({
      tenantId: context.tenant.id,
      actorUserId: context.session.user.id,
      action: "student.create",
      entityType: "Student",
      entityId: student.id,
      summary: `Created ${student.firstName} ${student.lastName} (${student.admissionNo})`,
      ip: await getClientIp(),
      userAgent: await getUserAgent(),
    });
  } catch (error) {
    return { error: safeMessage(error) };
  }

  revalidatePath("/students");
  revalidatePath("/dashboard");
  redirect(`/students/${studentId}`);
}

export async function importStudentsCsvAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const context = await contextFor("students:write");
  if (!context) return { error: "You do not have permission to import students." };
  if (!writeLimited(context.session.user.id)) {
    return { error: "Too many changes in a short time. Wait a minute and try again." };
  }

  const file = formData.get("csvFile");
  if (!(file instanceof File)) return { error: "Choose a CSV file." };
  if (file.size === 0) return { error: "The CSV file is empty." };
  if (file.size > 2 * 1024 * 1024) return { error: "The CSV file must be 2 MB or smaller." };
  if (!file.name.toLowerCase().endsWith(".csv")) return { error: "Only .csv files are accepted." };

  let text: string;
  try {
    text = await file.text();
  } catch {
    return { error: "Could not read the CSV file." };
  }
  if (text.includes("\u0000")) return { error: "The file must be a text CSV, not a binary file." };

  const parsed = parseCsv(text);
  if (!parsed.ok) return { error: parsed.error };
  if (parsed.rows.length > 1000) {
    return { error: "Import up to 1,000 learner rows at a time." };
  }

  const requiredHeaders = ["admission_no", "first_name", "last_name"];
  const missingHeaders = requiredHeaders.filter((header) => !parsed.headers.includes(header));
  if (missingHeaders.length > 0) {
    return {
      error: `Missing required headers: ${missingHeaders.join(", ")}.`,
    };
  }

  try {
    const result = await importStudentsFromCsv(
      context.tenant.id,
      parsed.rows as Array<{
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
      }>,
    );
    await audit({
      tenantId: context.tenant.id,
      actorUserId: context.session.user.id,
      action: "student.csv_import",
      entityType: "Student",
      summary: `Imported ${result.imported} learner rows from CSV`,
      metadata: {
        imported: result.imported,
        skipped: result.skipped,
        errorCount: result.errors.length,
      },
      ip: await getClientIp(),
      userAgent: await getUserAgent(),
    });
    revalidatePath("/students");
    revalidatePath("/dashboard");
    return {
      saved: true,
      imported: result.imported,
      skipped: result.skipped,
      errors: result.errors,
    };
  } catch (error) {
    console.error("[students] CSV import failed", error);
    return { error: "Could not import the CSV. No learner changes were saved." };
  }
}

export async function updateStudentAction(
  studentId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const context = await contextFor("students:write");
  if (!context) return { error: "You do not have permission to edit students." };
  if (!writeLimited(context.session.user.id)) {
    return { error: "Too many changes in a short time. Wait a minute and try again." };
  }

  const parsed = studentSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error);

  try {
    const student = await updateStudent(context.tenant.id, studentId, parsed.data);
    await audit({
      tenantId: context.tenant.id,
      actorUserId: context.session.user.id,
      action: "student.update",
      entityType: "Student",
      entityId: studentId,
      summary: `Updated ${student?.firstName ?? ""} ${student?.lastName ?? ""} (${parsed.data.admissionNo})`,
      ip: await getClientIp(),
      userAgent: await getUserAgent(),
    });
  } catch (error) {
    return { error: safeMessage(error) };
  }

  revalidatePath("/students");
  revalidatePath(`/students/${studentId}`);
  revalidatePath("/dashboard");
  redirect(`/students/${studentId}?saved=1`);
}

export async function linkGuardianAction(
  studentId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const context = await contextFor("guardians:write");
  if (!context) return { error: "You do not have permission to link guardians." };

  const parsed = linkGuardianSchema.safeParse({
    studentId,
    guardianId: formData.get("guardianId"),
    relationship: formData.get("relationship"),
    isPrimary: formData.get("isPrimary") === "on",
  });
  if (!parsed.success) return invalid(parsed.error);

  const result = await linkGuardian(context.tenant.id, parsed.data);
  if (!result.ok) return { error: result.error };

  await audit({
    tenantId: context.tenant.id,
    actorUserId: context.session.user.id,
    action: "student.guardian.link",
    entityType: "Student",
    entityId: studentId,
    summary: `Linked guardian ${parsed.data.relationship.toLowerCase()} to student`,
    ip: await getClientIp(),
    userAgent: await getUserAgent(),
  });

  revalidatePath(`/students/${studentId}`);
  revalidatePath("/guardians");
  return { saved: true };
}

export async function unlinkGuardianAction(formData: FormData): Promise<void> {
  const context = await contextFor("guardians:write");
  if (!context) return;

  const studentId = String(formData.get("studentId") ?? "");
  const guardianId = String(formData.get("guardianId") ?? "");
  if (!studentId || !guardianId) return;

  await unlinkGuardian(context.tenant.id, studentId, guardianId);

  await audit({
    tenantId: context.tenant.id,
    actorUserId: context.session.user.id,
    action: "student.guardian.unlink",
    entityType: "Student",
    entityId: studentId,
    summary: "Removed a guardian link from student",
    metadata: { guardianId },
    ip: await getClientIp(),
    userAgent: await getUserAgent(),
  });

  revalidatePath(`/students/${studentId}`);
  revalidatePath("/guardians");
}
