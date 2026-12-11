"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireSession } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { rateLimit, RATE_LIMITS } from "@/lib/rate-limit";
import { getClientIp, getUserAgent } from "@/lib/request";
import { audit } from "@/lib/audit";
import { saveClassRegister } from "@/lib/repositories/attendance";
import { attendanceRegisterSchema } from "@/lib/validators";
import type { FormState } from "@/lib/forms";

function invalid(error: z.ZodError): FormState {
  return {
    error: "Please fix the highlighted fields.",
    fieldErrors: z.flattenError(error).fieldErrors as Record<string, string[]>,
  };
}

function safeMessage(error: unknown): string {
  if (error instanceof Error) {
    const known = [
      "Future dates cannot be marked.",
      "Class not found.",
      "This class has no active learners.",
      "One or more learners are not in this class.",
    ];
    if (known.includes(error.message)) return error.message;
  }
  console.error("[attendance] action failed", error);
  return "Could not save the register. Try again.";
}

export async function saveAttendanceAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const { tenant, session } = await requireSession();
  if (!can(session.role, "attendance:write")) {
    return { error: "You do not have permission to mark attendance." };
  }
  if (
    !rateLimit(
      `write:${session.user.id}`,
      RATE_LIMITS.writePerUser.limit,
      RATE_LIMITS.writePerUser.windowMs,
    ).ok
  ) {
    return { error: "Too many changes in a short time. Wait a minute and try again." };
  }

  let entries: unknown;
  try {
    entries = JSON.parse(String(formData.get("entries") ?? "[]"));
  } catch {
    return { error: "The register could not be read. Refresh and try again." };
  }

  const parsed = attendanceRegisterSchema.safeParse({
    schoolClassId: formData.get("schoolClassId"),
    date: formData.get("date"),
    entries,
  });
  if (!parsed.success) return invalid(parsed.error);

  let result: Awaited<ReturnType<typeof saveClassRegister>>;
  try {
    result = await saveClassRegister(tenant.id, session.user.id, parsed.data);
  } catch (error) {
    return { error: safeMessage(error) };
  }

  await audit({
    tenantId: tenant.id,
    actorUserId: session.user.id,
    action: "attendance.mark",
    entityType: "Attendance",
    entityId: `${result.schoolClassId}:${result.date}`,
    summary: `Marked ${result.counts.marked} of ${result.enrolled} learners in ${result.className} for ${result.date}`,
    metadata: {
      schoolClassId: result.schoolClassId,
      date: result.date,
      counts: result.counts,
    },
    ip: await getClientIp(),
    userAgent: await getUserAgent(),
  });

  revalidatePath("/attendance");
  revalidatePath("/attendance/summary");
  for (const entry of parsed.data.entries) {
    revalidatePath(`/students/${entry.studentId}`);
  }
  return { saved: true };
}
