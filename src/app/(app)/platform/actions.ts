"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireSession } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { getClientIp, getUserAgent } from "@/lib/request";
import {
  createSchoolSchema,
  createOnboarderSchema,
  commissionStatusSchema,
  schoolFeatureSchema,
  schoolStatusSchema,
} from "@/lib/validators";
import {
  createSchool,
  createOnboarder,
  setCommissionStatus,
  setSchoolFeature,
  setSchoolStatus,
} from "@/lib/repositories/platform";
import type { FormState } from "@/lib/forms";

function requireSuperAdmin() {
  return requireSession().then((context) => {
    if (!context.session.user.isSuperAdmin) throw new Error("Platform administrator access required.");
    return context;
  });
}

export async function createSchoolAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  let context;
  try {
    context = await requireSuperAdmin();
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Platform administrator access required." };
  }

  const parsed = createSchoolSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return {
      error: "Please fix the highlighted school setup fields.",
      fieldErrors: z.flattenError(parsed.error).fieldErrors as Record<string, string[]>,
    };
  }

  try {
    const tenant = await createSchool({
      ...parsed.data,
      onboarderId: parsed.data.onboarderId || undefined,
      commissionCents: parsed.data.commission,
    });
    await audit({
      tenantId: tenant.id,
      actorUserId: context.session.user.id,
      action: "platform.school_created",
      entityType: "Tenant",
      entityId: tenant.id,
      summary: `Created school ${tenant.name} (${tenant.slug})`,
      metadata: { slug: tenant.slug, category: tenant.schoolCategory },
      ip: await getClientIp(),
      userAgent: await getUserAgent(),
    });
    revalidatePath("/platform/schools");
    return { saved: true };
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : "Could not create the school.",
    };
  }
}

export async function setSchoolStatusAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  let context;
  try {
    context = await requireSuperAdmin();
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Platform administrator access required." };
  }

  const parsed = schoolStatusSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Invalid school status." };
  try {
    const tenant = await setSchoolStatus(parsed.data.tenantId, parsed.data.status);
    await audit({
      tenantId: tenant.id,
      actorUserId: context.session.user.id,
      action: "platform.school_status_changed",
      entityType: "Tenant",
      entityId: tenant.id,
      summary: `${tenant.status === "active" ? "Enabled" : "Suspended"} school ${tenant.name}`,
      metadata: { status: tenant.status },
      ip: await getClientIp(),
      userAgent: await getUserAgent(),
    });
    revalidatePath("/platform/schools");
    return { saved: true };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not change school status." };
  }
}

export async function setSchoolFeatureAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  let context;
  try {
    context = await requireSuperAdmin();
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Platform administrator access required." };
  }

  const parsed = schoolFeatureSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Invalid feature setting." };
  try {
    const result = await setSchoolFeature(parsed.data.tenantId, parsed.data.feature, parsed.data.enabled);
    await audit({
      tenantId: result.tenantId,
      actorUserId: context.session.user.id,
      action: "platform.school_feature_changed",
      entityType: "TenantFeature",
      entityId: result.tenantId,
      summary: `${result.enabled ? "Enabled" : "Disabled"} ${result.feature} for a school`,
      metadata: result,
      ip: await getClientIp(),
      userAgent: await getUserAgent(),
    });
    revalidatePath("/platform/schools");
    revalidatePath("/dashboard");
    revalidatePath("/students");
    revalidatePath("/attendance");
    revalidatePath("/timetable");
    revalidatePath("/guardians");
    revalidatePath("/fees");
    revalidatePath("/capitation");
    revalidatePath("/messages");
    return { saved: true };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not change feature status." };
  }
}

export async function createOnboarderAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  let context;
  try {
    context = await requireSuperAdmin();
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Platform administrator access required." };
  }

  const parsed = createOnboarderSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return {
      error: "Please fix the onboarder fields.",
      fieldErrors: z.flattenError(parsed.error).fieldErrors as Record<string, string[]>,
    };
  }
  try {
    const onboarder = await createOnboarder({
      name: parsed.data.name,
      email: parsed.data.email,
      phone: parsed.data.phone,
      defaultCommissionCents: parsed.data.defaultCommission,
      currency: parsed.data.currency,
    });
    await audit({
      tenantId: null,
      actorUserId: context.session.user.id,
      action: "platform.onboarder_created",
      entityType: "Onboarder",
      entityId: onboarder.id,
      summary: `Created onboarder ${onboarder.name} (${onboarder.code})`,
      metadata: { code: onboarder.code, email: onboarder.email },
      ip: await getClientIp(),
      userAgent: await getUserAgent(),
    });
    revalidatePath("/platform/schools");
    return { saved: true };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not create the onboarder." };
  }
}

export async function setCommissionStatusAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  let context;
  try {
    context = await requireSuperAdmin();
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Platform administrator access required." };
  }

  const parsed = commissionStatusSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Invalid commission status." };
  try {
    const commission = await setCommissionStatus(
      parsed.data.commissionId,
      parsed.data.status,
      parsed.data.paidReference,
      parsed.data.notes,
    );
    await audit({
      tenantId: commission.tenantId,
      actorUserId: context.session.user.id,
      action: "platform.commission_status_changed",
      entityType: "OnboardingCommission",
      entityId: commission.id,
      summary: `Changed onboarding commission to ${commission.status}`,
      metadata: {
        tenantId: commission.tenantId,
        onboarderId: commission.onboarderId,
        amountCents: commission.amountCents,
        status: commission.status,
      },
      ip: await getClientIp(),
      userAgent: await getUserAgent(),
    });
    revalidatePath("/platform/schools");
    return { saved: true };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not update commission." };
  }
}
