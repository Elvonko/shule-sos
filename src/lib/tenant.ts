import type { Tenant as TenantModel } from "@prisma/client";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { prisma } from "./db";

export type Tenant = TenantModel;

export async function getTenantBySlug(slug: string): Promise<TenantModel | null> {
  return prisma.tenant.findUnique({ where: { slug } });
}

/**
 * Only set when the host or ?tenant= actually names a school. The marketing
 * site uses this to stay public on the bare product domain.
 */
export async function getResolvedTenantSlug(): Promise<string | null> {
  const requestHeaders = await headers();
  const slug = requestHeaders.get("x-tenant-slug");
  return slug && slug.trim() ? slug : null;
}

/**
 * The middleware resolves <slug>.host (or ?tenant= on localhost) and sets
 * x-tenant-slug. Every query is then scoped by the resulting tenant id.
 */
export async function getCurrentTenant(): Promise<TenantModel> {
  const requestHeaders = await headers();
  const slug =
    requestHeaders.get("x-tenant-slug") ||
    process.env.DEFAULT_TENANT_SLUG ||
    "kianda";

  const tenant = await getTenantBySlug(slug);
  if (!tenant || tenant.status !== "active") notFound();
  return tenant;
}
