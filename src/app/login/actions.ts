"use server";

import { redirect } from "next/navigation";
import { getCurrentTenant } from "@/lib/tenant";
import { authenticate } from "@/lib/auth-service";
import { getClientIp, getUserAgent, safeNextPath } from "@/lib/request";
import { setSessionCookie } from "@/lib/session";
import { loginSchema } from "@/lib/validators";

export type LoginState = { error?: string };

export async function loginAction(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const tenant = await getCurrentTenant();

  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
    next: formData.get("next") ?? undefined,
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check the form and try again." };
  }

  const result = await authenticate({
    email: parsed.data.email,
    password: parsed.data.password,
    tenantId: tenant.id,
    ip: await getClientIp(),
    userAgent: await getUserAgent(),
  });

  if (!result.ok) return { error: result.error };

  await setSessionCookie(result.token, result.expiresAt);
  // Parents only have the portal; ignore any staff `next` target they supply.
  if (result.role === "PARENT") redirect("/portal");
  redirect(safeNextPath(parsed.data.next));
}
