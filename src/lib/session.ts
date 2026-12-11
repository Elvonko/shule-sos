import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { ROLES, type Role } from "./rbac";
import { audit } from "./audit";
import { prisma } from "./db";

const PROD_COOKIE = "__Host-sid";
const DEV_COOKIE = "sid";
const TTL_DAYS = Number(process.env.SESSION_TTL_DAYS || "7");

export function sessionCookieName(): string {
  return process.env.NODE_ENV === "production" ? PROD_COOKIE : DEV_COOKIE;
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function asRole(value: string | null | undefined): Role | null {
  return value && (ROLES as readonly string[]).includes(value)
    ? (value as Role)
    : null;
}

export type SessionContext = {
  sessionId: string;
  tenantId: string;
  role: Role;
  user: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    isSuperAdmin: boolean;
  };
};

export async function createSession(input: {
  userId: string;
  tenantId: string;
  ip?: string;
  userAgent?: string;
}): Promise<{ token: string; expiresAt: Date }> {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + TTL_DAYS * 24 * 60 * 60 * 1000);

  await prisma.session.deleteMany({
    where: { userId: input.userId, expiresAt: { lt: new Date() } },
  });

  await prisma.session.create({
    data: {
      tokenHash: hashToken(token),
      userId: input.userId,
      tenantId: input.tenantId,
      expiresAt,
      ip: input.ip,
      userAgent: input.userAgent,
    },
  });

  return { token, expiresAt };
}

export async function setSessionCookie(token: string, expiresAt: Date): Promise<void> {
  const store = await cookies();
  store.set(sessionCookieName(), token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const store = await cookies();
  store.set(sessionCookieName(), "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}

export async function getSession(tenantId: string): Promise<SessionContext | null> {
  const store = await cookies();
  const token = store.get(sessionCookieName())?.value;
  if (!token) return null;

  const session = await prisma.session.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: true },
  });
  if (!session) return null;

  if (session.expiresAt.getTime() <= Date.now()) {
    await prisma.session.delete({ where: { id: session.id } }).catch(() => {});
    return null;
  }

  if (session.user.status !== "active") return null;

  // A session is bound to the tenant it was created on. Host-only cookies
  // already prevent cross-subdomain reuse; this is defence in depth.
  if (session.tenantId !== tenantId) return null;

  const membership = await prisma.membership.findUnique({
    where: { userId_tenantId: { userId: session.userId, tenantId } },
    select: { role: true },
  });

  const role: Role | null = session.user.isSuperAdmin
    ? "SUPER_ADMIN"
    : asRole(membership?.role);
  if (!role) return null;

  if (Date.now() - session.lastSeenAt.getTime() > 5 * 60_000) {
    await prisma.session
      .update({ where: { id: session.id }, data: { lastSeenAt: new Date() } })
      .catch(() => {});
  }

  return {
    sessionId: session.id,
    tenantId,
    role,
    user: {
      id: session.user.id,
      email: session.user.email,
      firstName: session.user.firstName,
      lastName: session.user.lastName,
      isSuperAdmin: session.user.isSuperAdmin,
    },
  };
}

export async function destroySession(): Promise<void> {
  const store = await cookies();
  const token = store.get(sessionCookieName())?.value;

  if (token) {
    const session = await prisma.session.findUnique({
      where: { tokenHash: hashToken(token) },
      select: { id: true, tenantId: true, userId: true },
    });
    if (session) {
      await prisma.session.delete({ where: { id: session.id } }).catch(() => {});
      await audit({
        tenantId: session.tenantId,
        actorUserId: session.userId,
        action: "auth.logout",
        entityType: "Session",
        entityId: session.id,
        summary: "User signed out",
      });
    }
  }

  await clearSessionCookie();
}

export async function destroyAllSessions(userId: string): Promise<void> {
  await prisma.session.deleteMany({ where: { userId } });
}
