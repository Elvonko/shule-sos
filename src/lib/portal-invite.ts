import { createHash, randomBytes } from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { hashPassword } from "./password";

export const INVITE_TTL_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Only the hash is stored; the raw token exists in the invite link. */
export function hashInviteToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export type InviteState = "valid" | "accepted" | "revoked" | "expired" | "linked";

export async function findInviteByToken(tenantId: string, token: string) {
  const invite = await prisma.guardianInvite.findFirst({
    where: { tokenHash: hashInviteToken(token) },
    include: {
      guardian: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
          phone: true,
          userId: true,
        },
      },
    },
  });
  if (!invite || invite.tenantId !== tenantId) return null;

  const state: InviteState = invite.acceptedAt
    ? "accepted"
    : invite.revokedAt
      ? "revoked"
      : invite.expiresAt.getTime() <= Date.now()
        ? "expired"
        : invite.guardian.userId
          ? "linked"
          : "valid";

  return { ...invite, state };
}

export type CreatedInvite = {
  inviteId: string;
  token: string;
  expiresAt: Date;
};

/**
 * Creates a single-use invite and revokes any earlier active invite for the
 * same guardian, so only the newest link works.
 */
export async function createGuardianInvite(input: {
  tenantId: string;
  guardianId: string;
  email: string;
  invitedByUserId: string;
}): Promise<CreatedInvite> {
  const email = input.email.trim().toLowerCase();

  const guardian = await prisma.guardian.findFirst({
    where: { id: input.guardianId, tenantId: input.tenantId },
    select: { id: true, userId: true, email: true },
  });
  if (!guardian) throw new Error("Guardian not found.");
  if (guardian.userId) throw new Error("This guardian already has portal access.");

  const existingUser = await prisma.user.findUnique({
    where: { email },
    select: { id: true },
  });
  if (existingUser) throw new Error("An account with that email already exists.");

  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + INVITE_TTL_DAYS * DAY_MS);
  const tokenHash = hashInviteToken(token);

  const invite = await prisma.$transaction(async (tx) => {
    await tx.guardianInvite.updateMany({
      where: {
        tenantId: input.tenantId,
        guardianId: guardian.id,
        acceptedAt: null,
        revokedAt: null,
      },
      data: { revokedAt: new Date() },
    });

    if (guardian.email !== email) {
      await tx.guardian.update({ where: { id: guardian.id }, data: { email } });
    }

    return tx.guardianInvite.create({
      data: {
        tenantId: input.tenantId,
        guardianId: guardian.id,
        email,
        tokenHash,
        expiresAt,
        invitedByUserId: input.invitedByUserId,
      },
      select: { id: true },
    });
  });

  return { inviteId: invite.id, token, expiresAt };
}

export type AcceptInviteResult =
  | {
      ok: true;
      inviteId: string;
      user: { id: string; email: string; firstName: string; lastName: string };
    }
  | { ok: false; error: string };

const INVALID_INVITE = "This invite link is no longer valid.";

export async function acceptGuardianInvite(input: {
  tenantId: string;
  token: string;
  password: string;
}): Promise<AcceptInviteResult> {
  const invite = await prisma.guardianInvite.findUnique({
    where: { tokenHash: hashInviteToken(input.token) },
    include: {
      guardian: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          phone: true,
          userId: true,
        },
      },
    },
  });

  if (!invite || invite.tenantId !== input.tenantId) {
    return { ok: false, error: INVALID_INVITE };
  }
  if (invite.acceptedAt || invite.revokedAt || invite.expiresAt.getTime() <= Date.now()) {
    return { ok: false, error: INVALID_INVITE };
  }
  if (invite.guardian.userId) {
    return { ok: false, error: "This guardian already has portal access. Sign in instead." };
  }

  const existingUser = await prisma.user.findUnique({
    where: { email: invite.email },
    select: { id: true },
  });
  if (existingUser) {
    return { ok: false, error: "An account with that email already exists. Sign in instead." };
  }

  const passwordHash = await hashPassword(input.password);

  try {
    const user = await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          email: invite.email,
          phone: invite.guardian.phone,
          passwordHash,
          firstName: invite.guardian.firstName,
          lastName: invite.guardian.lastName,
          status: "active",
        },
        select: { id: true, email: true, firstName: true, lastName: true },
      });

      await tx.membership.create({
        data: { userId: created.id, tenantId: invite.tenantId, role: "PARENT" },
      });

      // Claim the guardian exactly once, even if two accepts race.
      const claimed = await tx.guardian.updateMany({
        where: { id: invite.guardian.id, tenantId: invite.tenantId, userId: null },
        data: { userId: created.id },
      });
      if (claimed.count === 0) throw new Error("INVITE_RACE");

      const marked = await tx.guardianInvite.updateMany({
        where: {
          id: invite.id,
          acceptedAt: null,
          revokedAt: null,
          expiresAt: { gt: new Date() },
        },
        data: { acceptedAt: new Date(), acceptedUserId: created.id },
      });
      if (marked.count === 0) throw new Error("INVITE_RACE");

      return created;
    });

    return { ok: true, inviteId: invite.id, user };
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return { ok: false, error: "An account with that email already exists. Sign in instead." };
    }
    if (error instanceof Error && error.message === "INVITE_RACE") {
      return { ok: false, error: INVALID_INVITE };
    }
    throw error;
  }
}

/**
 * Removes portal access entirely: revokes pending invites, detaches the guardian,
 * deletes the parent membership and sessions, and deletes the parent-only user.
 */
export async function revokeGuardianAccess(tenantId: string, guardianId: string) {
  const guardian = await prisma.guardian.findFirst({
    where: { id: guardianId, tenantId },
    select: { id: true, userId: true },
  });
  if (!guardian) throw new Error("Guardian not found.");

  await prisma.$transaction(async (tx) => {
    await tx.guardianInvite.updateMany({
      where: { tenantId, guardianId, acceptedAt: null, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    if (!guardian.userId) return;

    const memberships = await tx.membership.findMany({
      where: { userId: guardian.userId },
      select: { role: true },
    });
    if (memberships.some((membership) => membership.role !== "PARENT")) {
      throw new Error("This account also has staff access. Remove the staff membership first.");
    }

    await tx.guardian.update({ where: { id: guardianId }, data: { userId: null } });
    await tx.membership.deleteMany({ where: { userId: guardian.userId, tenantId } });
    await tx.session.deleteMany({ where: { userId: guardian.userId, tenantId } });

    // Keep a shared account if it still belongs to another school.
    const [remainingMemberships, remainingLinks] = await Promise.all([
      tx.membership.count({ where: { userId: guardian.userId } }),
      tx.guardian.count({ where: { userId: guardian.userId } }),
    ]);
    if (remainingMemberships === 0 && remainingLinks === 0) {
      await tx.user.delete({ where: { id: guardian.userId } });
    }
  });

  return guardian;
}
