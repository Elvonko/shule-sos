"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireSession } from "@/lib/auth";
import { can, type Permission } from "@/lib/rbac";
import { rateLimit, RATE_LIMITS } from "@/lib/rate-limit";
import { getClientIp, getUserAgent } from "@/lib/request";
import { audit } from "@/lib/audit";
import { createStudent, updateStudent } from "@/lib/repositories/students";
import { linkGuardian, unlinkGuardian } from "@/lib/repositories/guardians";
import { linkGuardianSchema, studentSchema } from "@/lib/validators";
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
