"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { getCurrentTenant } from "@/lib/tenant";
import { acceptGuardianInvite } from "@/lib/portal-invite";
import { acceptInviteSchema } from "@/lib/validators";
import { passwordProblems } from "@/lib/password";
import { rateLimit, RATE_LIMITS } from "@/lib/rate-limit";
import { getClientIp, getUserAgent } from "@/lib/request";
import { createSession, setSessionCookie } from "@/lib/session";
import { audit } from "@/lib/audit";

export type AcceptState = {
  error?: string;
  fieldErrors?: Record<string, string[]>;
};

export async function acceptInviteAction(
  _prev: AcceptState,
  formData: FormData,
): Promise<AcceptState> {
  const ip = await getClientIp();
  const limit = rateLimit(
    `invite:${ip}`,
    RATE_LIMITS.inviteAcceptPerIp.limit,
    RATE_LIMITS.inviteAcceptPerIp.windowMs,
  );
  if (!limit.ok) {
    return {
      error: `Too many attempts. Try again in ${limit.retryAfterSeconds} seconds.`,
    };
  }

  const parsed = acceptInviteSchema.safeParse({
    token: formData.get("token"),
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });
  if (!parsed.success) {
    return {
      error: "Check the form and try again.",
      fieldErrors: z.flattenError(parsed.error).fieldErrors as Record<string, string[]>,
    };
  }

  const problems = passwordProblems(parsed.data.password);
  if (problems.length > 0) {
    return {
      error: "Choose a stronger password.",
      fieldErrors: { password: problems },
    };
  }

  const tenant = await getCurrentTenant();
  const result = await acceptGuardianInvite({
    tenantId: tenant.id,
    token: parsed.data.token,
    password: parsed.data.password,
  });
  if (!result.ok) return { error: result.error };

  const userAgent = await getUserAgent();
  const session = await createSession({
    userId: result.user.id,
    tenantId: tenant.id,
    ip,
    userAgent,
  });
  await setSessionCookie(session.token, session.expiresAt);

  await audit({
    tenantId: tenant.id,
    actorUserId: result.user.id,
    action: "portal.invite_accepted",
    entityType: "GuardianInvite",
    entityId: result.inviteId,
    summary: `${result.user.firstName} ${result.user.lastName} activated parent portal access`,
    metadata: { email: result.user.email },
    ip,
    userAgent,
  });

  redirect("/portal");
}
