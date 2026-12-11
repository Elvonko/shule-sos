import { prisma } from "./db";
import { hashPassword, verifyPassword } from "./password";
import { rateLimit, resetRateLimit, RATE_LIMITS } from "./rate-limit";
import { createSession } from "./session";
import { ROLES, type Role } from "./rbac";
import { audit } from "./audit";

let dummyHash: Promise<string> | null = null;
function getDummyHash(): Promise<string> {
  dummyHash ??= hashPassword("not-a-real-password");
  return dummyHash;
}

export type AuthResult =
  | {
      ok: true;
      token: string;
      expiresAt: Date;
      role: Role;
      user: { id: string; email: string; firstName: string; lastName: string };
    }
  | { ok: false; error: string; status: number };

export async function authenticate(input: {
  email: string;
  password: string;
  tenantId: string;
  ip: string;
  userAgent: string;
}): Promise<AuthResult> {
  const email = input.email.trim().toLowerCase();
  const identityKey = `login:id:${input.tenantId}:${email}`;
  const ipKey = `login:ip:${input.ip}`;

  const identityLimit = rateLimit(
    identityKey,
    RATE_LIMITS.loginPerIdentity.limit,
    RATE_LIMITS.loginPerIdentity.windowMs,
  );
  if (!identityLimit.ok) {
    await audit({
      tenantId: input.tenantId,
      action: "auth.login_blocked",
      entityType: "User",
      summary: "Login blocked by identity rate limit",
      metadata: { email },
      ip: input.ip,
      userAgent: input.userAgent,
    });
    return {
      ok: false,
      error: `Too many attempts. Try again in ${identityLimit.retryAfterSeconds} seconds.`,
      status: 429,
    };
  }

  const ipLimit = rateLimit(
    ipKey,
    RATE_LIMITS.loginPerIp.limit,
    RATE_LIMITS.loginPerIp.windowMs,
  );
  if (!ipLimit.ok) {
    await audit({
      tenantId: input.tenantId,
      action: "auth.login_blocked",
      entityType: "User",
      summary: "Login blocked by IP rate limit",
      metadata: { email },
      ip: input.ip,
      userAgent: input.userAgent,
    });
    return {
      ok: false,
      error: `Too many attempts. Try again in ${ipLimit.retryAfterSeconds} seconds.`,
      status: 429,
    };
  }

  const user = await prisma.user.findUnique({
    where: { email },
    include: {
      memberships: {
        where: { tenantId: input.tenantId },
        select: { role: true },
      },
    },
  });

  // Always run a hash verification so a missing account does not answer faster.
  const storedHash = user?.passwordHash ?? (await getDummyHash());
  const valid = await verifyPassword(input.password, storedHash);

  if (!user || !valid || user.status !== "active") {
    await audit({
      tenantId: input.tenantId,
      actorUserId: user?.id ?? null,
      action: "auth.login_failed",
      entityType: "User",
      entityId: user?.id ?? null,
      summary: "Failed sign-in",
      metadata: { email },
      ip: input.ip,
      userAgent: input.userAgent,
    });
    return { ok: false, error: "Invalid email or password.", status: 401 };
  }

  const membershipRole = user.memberships[0]?.role;
  const role: Role | null = user.isSuperAdmin
    ? "SUPER_ADMIN"
    : membershipRole && (ROLES as readonly string[]).includes(membershipRole)
      ? (membershipRole as Role)
      : null;

  if (!role) {
    await audit({
      tenantId: input.tenantId,
      actorUserId: user.id,
      action: "auth.login_failed",
      entityType: "User",
      entityId: user.id,
      summary: "Sign-in attempted without a membership on this tenant",
      metadata: { email },
      ip: input.ip,
      userAgent: input.userAgent,
    });
    return { ok: false, error: "Invalid email or password.", status: 401 };
  }

  resetRateLimit(identityKey);
  const { token, expiresAt } = await createSession({
    userId: user.id,
    tenantId: input.tenantId,
    ip: input.ip,
    userAgent: input.userAgent,
  });

  await audit({
    tenantId: input.tenantId,
    actorUserId: user.id,
    action: "auth.login",
    entityType: "User",
    entityId: user.id,
    summary: `${user.firstName} ${user.lastName} signed in`,
    metadata: { role },
    ip: input.ip,
    userAgent: input.userAgent,
  });

  return {
    ok: true,
    token,
    expiresAt,
    role,
    user: {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
    },
  };
}
