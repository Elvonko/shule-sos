import "server-only";
import { redirect } from "next/navigation";
import { getCurrentTenant } from "./tenant";
import { getSession, type SessionContext } from "./session";
import { assertCan, type Permission } from "./rbac";

export type AuthContext = {
  tenant: { id: string; slug: string; name: string; currency: string; timezone: string };
  session: SessionContext;
};

/** Every protected page and action funnels through here. */
export async function requireSession(): Promise<AuthContext> {
  const tenant = await getCurrentTenant();
  const session = await getSession(tenant.id);
  if (!session) redirect("/login");

  return {
    tenant: {
      id: tenant.id,
      slug: tenant.slug,
      name: tenant.name,
      currency: tenant.currency,
      timezone: tenant.timezone,
    },
    session,
  };
}

export async function requirePermission(permission: Permission): Promise<AuthContext> {
  const context = await requireSession();
  assertCan(context.session.role, permission);
  return context;
}
