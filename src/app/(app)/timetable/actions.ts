"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireSession } from "@/lib/auth";
import { can, type Permission } from "@/lib/rbac";
import { rateLimit, RATE_LIMITS } from "@/lib/rate-limit";
import { getClientIp, getUserAgent } from "@/lib/request";
import { audit } from "@/lib/audit";
import {
  deleteTimetableSlot,
  saveSubject,
  saveTimetablePeriod,
  saveTimetableSlot,
} from "@/lib/repositories/timetable";
import {
  subjectSchema,
  timetablePeriodSchema,
  timetableSlotSchema,
} from "@/lib/validators";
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

function safeMessage(error: unknown, fallback: string): string {
  if (error instanceof Error) {
    const known = [
      "A subject with that name or code already exists.",
      "A period with that name already exists.",
      "The end time must be after the start time.",
      "Academic year not found.",
      "Class not found.",
      "Subject not found.",
      "Period not found.",
      "Teacher not found.",
      "This class already has a lesson in that period.",
    ];
    if (known.includes(error.message)) return error.message;
    if (error.message.startsWith("That period overlaps ")) return error.message;
    if (error.message.startsWith("That teacher is already booked")) return error.message;
  }
  console.error("[timetable] action failed", error);
  return fallback;
}

export async function saveSubjectAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const context = await contextFor("timetable:write");
  if (!context) return { error: "You do not have permission to manage the timetable." };
  if (!writeLimited(context.session.user.id)) {
    return { error: "Too many changes in a short time. Wait a minute and try again." };
  }

  const parsed = subjectSchema.safeParse({
    name: formData.get("name"),
    code: formData.get("code") || undefined,
  });
  if (!parsed.success) return invalid(parsed.error);

  try {
    const result = await saveSubject(context.tenant.id, parsed.data);
    await audit({
      tenantId: context.tenant.id,
      actorUserId: context.session.user.id,
      action: "timetable.subject.save",
      entityType: "Subject",
      entityId: result.subject.id,
      summary: `${result.created ? "Created" : "Updated"} subject ${result.subject.name}`,
      metadata: { name: result.subject.name, code: result.subject.code },
      ip: await getClientIp(),
      userAgent: await getUserAgent(),
    });
  } catch (error) {
    return { error: safeMessage(error, "Could not save the subject. Try again.") };
  }

  revalidatePath("/timetable");
  return { saved: true };
}

export async function savePeriodAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const context = await contextFor("timetable:write");
  if (!context) return { error: "You do not have permission to manage the timetable." };
  if (!writeLimited(context.session.user.id)) {
    return { error: "Too many changes in a short time. Wait a minute and try again." };
  }

  const parsed = timetablePeriodSchema.safeParse({
    name: formData.get("name"),
    startTime: formData.get("startTime"),
    endTime: formData.get("endTime"),
  });
  if (!parsed.success) return invalid(parsed.error);

  try {
    const result = await saveTimetablePeriod(context.tenant.id, parsed.data);
    await audit({
      tenantId: context.tenant.id,
      actorUserId: context.session.user.id,
      action: "timetable.period.save",
      entityType: "TimetablePeriod",
      entityId: result.period.id,
      summary: `${result.created ? "Created" : "Updated"} period ${result.period.name} (${result.period.startLabel}–${result.period.endLabel})`,
      metadata: {
        name: result.period.name,
        startMinute: result.period.startMinute,
        endMinute: result.period.endMinute,
      },
      ip: await getClientIp(),
      userAgent: await getUserAgent(),
    });
  } catch (error) {
    return { error: safeMessage(error, "Could not save the period. Try again.") };
  }

  revalidatePath("/timetable");
  return { saved: true };
}

export async function saveSlotAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const context = await contextFor("timetable:write");
  if (!context) return { error: "You do not have permission to manage the timetable." };
  if (!writeLimited(context.session.user.id)) {
    return { error: "Too many changes in a short time. Wait a minute and try again." };
  }

  const parsed = timetableSlotSchema.safeParse({
    academicYearId: formData.get("academicYearId"),
    schoolClassId: formData.get("schoolClassId"),
    subjectId: formData.get("subjectId"),
    timetablePeriodId: formData.get("timetablePeriodId"),
    teacherUserId: formData.get("teacherUserId") || undefined,
    dayOfWeek: formData.get("dayOfWeek"),
    room: formData.get("room") || undefined,
  });
  if (!parsed.success) return invalid(parsed.error);

  try {
    const result = await saveTimetableSlot(context.tenant.id, parsed.data);
    await audit({
      tenantId: context.tenant.id,
      actorUserId: context.session.user.id,
      action: "timetable.slot.save",
      entityType: "TimetableSlot",
      entityId: result.slot.id,
      summary: `Added ${result.subjectName} for ${result.schoolClassName} on day ${result.slot.dayOfWeek} ${result.periodName} (${result.academicYearName})`,
      metadata: {
        academicYearId: parsed.data.academicYearId,
        schoolClassId: parsed.data.schoolClassId,
        subjectId: parsed.data.subjectId,
        timetablePeriodId: parsed.data.timetablePeriodId,
        teacherUserId: parsed.data.teacherUserId ?? null,
        dayOfWeek: parsed.data.dayOfWeek,
        room: parsed.data.room ?? null,
      },
      ip: await getClientIp(),
      userAgent: await getUserAgent(),
    });
  } catch (error) {
    return { error: safeMessage(error, "Could not save the lesson. Try again.") };
  }

  revalidatePath("/timetable");
  revalidatePath("/portal");
  return { saved: true };
}

export async function deleteSlotAction(formData: FormData): Promise<void> {
  const context = await contextFor("timetable:write");
  if (!context) return;
  if (!writeLimited(context.session.user.id)) return;

  const parsed = z.string().trim().min(1).safeParse(formData.get("slotId"));
  if (!parsed.success) return;

  try {
    const result = await deleteTimetableSlot(context.tenant.id, parsed.data);
    await audit({
      tenantId: context.tenant.id,
      actorUserId: context.session.user.id,
      action: "timetable.slot.delete",
      entityType: "TimetableSlot",
      entityId: result.id,
      summary: `Removed ${result.subjectName} from ${result.schoolClassName} on day ${result.dayOfWeek} ${result.periodName}`,
      metadata: { dayOfWeek: result.dayOfWeek },
      ip: await getClientIp(),
      userAgent: await getUserAgent(),
    });
  } catch (error) {
    console.error("[timetable] delete failed", error);
    return;
  }

  revalidatePath("/timetable");
  revalidatePath("/portal");
}
