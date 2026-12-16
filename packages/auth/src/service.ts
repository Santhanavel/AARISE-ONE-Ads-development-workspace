import { and, eq, gt, isNull } from "drizzle-orm";
import type { Database } from "@aarise/database";
import { auditLogs, sessions, staffRoleAssignments, users } from "@aarise/database";
import { sanitizeAuditMetadata } from "@aarise/domain";
import {
  buildTotpUri,
  decryptSecret,
  encryptSecret,
  generateOpaqueToken,
  generateTotpSecret,
  hashPassword,
  hashToken,
  verifyPassword,
  verifyTotpCode,
} from "./crypto";
import { AuthError } from "./rbac";

export interface RequestContext {
  requestId: string;
  ipHash?: string;
  userAgent?: string;
}

const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

export async function recordAuditLog(
  db: Database,
  params: {
    actorUserId?: string | null;
    organizationId?: string | null;
    action: string;
    targetType: string;
    targetId?: string | null;
    requestId: string;
    ipHash?: string;
    metadata?: Record<string, unknown>;
  },
): Promise<void> {
  await db.insert(auditLogs).values({
    actorUserId: params.actorUserId ?? null,
    organizationId: params.organizationId ?? null,
    action: params.action,
    targetType: params.targetType,
    targetId: params.targetId ?? null,
    requestId: params.requestId,
    ipHash: params.ipHash ?? null,
    metadata: sanitizeAuditMetadata(params.metadata),
  });
}

export async function registerUser(
  db: Database,
  input: { email: string; password: string; fullName: string },
  ctx: RequestContext,
): Promise<{ user: { id: string; email: string; fullName: string }; sessionToken: string }> {
  const normalizedEmail = input.email.trim().toLowerCase();

  const existing = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, normalizedEmail))
    .limit(1);

  if (existing.length > 0) {
    throw new AuthError("EMAIL_EXISTS", "An account with this email already exists", 409);
  }

  const passwordHash = await hashPassword(input.password);
  const rawToken = generateOpaqueToken();
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  const createdUser = await db.transaction(async (tx) => {
    const [user] = await tx
      .insert(users)
      .values({
        email: normalizedEmail,
        fullName: input.fullName.trim(),
        passwordHash,
      })
      .returning({
        id: users.id,
        email: users.email,
        fullName: users.fullName,
      });

    if (!user) throw new Error("Failed to create user");

    await tx.insert(sessions).values({
      userId: user.id,
      tokenHash,
      ipHash: ctx.ipHash ?? null,
      userAgent: ctx.userAgent?.slice(0, 500) ?? null,
      expiresAt,
    });

    await tx.insert(auditLogs).values({
      actorUserId: user.id,
      action: "auth.user_registered",
      targetType: "user",
      targetId: user.id,
      requestId: ctx.requestId,
      ipHash: ctx.ipHash ?? null,
      metadata: { email: normalizedEmail },
    });

    return user;
  });

  return { user: createdUser, sessionToken: rawToken };
}

export async function loginUser(
  db: Database,
  input: { email: string; password: string; totpCode?: string },
  mfaEncryptionKey: string,
  ctx: RequestContext,
): Promise<{
  user: { id: string; email: string; fullName: string; mfaEnabled: boolean };
  sessionToken: string;
}> {
  const normalizedEmail = input.email.trim().toLowerCase();
  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.email, normalizedEmail))
    .limit(1);

  if (!user) {
    throw new AuthError("INVALID_CREDENTIALS", "Invalid email or password", 401);
  }

  if (user.status !== "active") {
    throw new AuthError("ACCOUNT_SUSPENDED", "This account is not active", 403);
  }

  const valid = await verifyPassword(input.password, user.passwordHash);
  if (!valid) {
    await recordAuditLog(db, {
      actorUserId: user.id,
      action: "auth.login_failed",
      targetType: "user",
      targetId: user.id,
      requestId: ctx.requestId,
      ipHash: ctx.ipHash,
      metadata: { reason: "invalid_password" },
    });
    throw new AuthError("INVALID_CREDENTIALS", "Invalid email or password", 401);
  }

  let mfaVerifiedAt: Date | null = null;
  if (user.mfaEnabled) {
    if (!input.totpCode) {
      throw new AuthError("MFA_CODE_REQUIRED", "TOTP verification code is required", 401);
    }
    if (!user.mfaSecretEncrypted) {
      throw new AuthError("MFA_MISCONFIGURED", "MFA is enabled but no secret is stored", 500);
    }
    const secret = decryptSecret(user.mfaSecretEncrypted, mfaEncryptionKey);
    if (!verifyTotpCode(secret, input.totpCode)) {
      await recordAuditLog(db, {
        actorUserId: user.id,
        action: "auth.login_failed",
        targetType: "user",
        targetId: user.id,
        requestId: ctx.requestId,
        ipHash: ctx.ipHash,
        metadata: { reason: "invalid_totp" },
      });
      throw new AuthError("INVALID_MFA_CODE", "Invalid TOTP verification code", 401);
    }
    mfaVerifiedAt = new Date();
  }

  const rawToken = generateOpaqueToken();
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  await db.transaction(async (tx) => {
    await tx.insert(sessions).values({
      userId: user.id,
      tokenHash,
      ipHash: ctx.ipHash ?? null,
      userAgent: ctx.userAgent?.slice(0, 500) ?? null,
      mfaVerifiedAt,
      expiresAt,
    });

    await tx.insert(auditLogs).values({
      actorUserId: user.id,
      action: "auth.login_succeeded",
      targetType: "user",
      targetId: user.id,
      requestId: ctx.requestId,
      ipHash: ctx.ipHash ?? null,
      metadata: { mfaVerified: Boolean(mfaVerifiedAt) },
    });
  });

  return {
    user: {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      mfaEnabled: user.mfaEnabled,
    },
    sessionToken: rawToken,
  };
}

export interface AuthenticatedContext {
  user: {
    id: string;
    email: string;
    fullName: string;
    mfaEnabled: boolean;
    status: string;
  };
  session: {
    id: string;
    mfaVerifiedAt: Date | null;
    expiresAt: Date;
  };
  staffRoles: string[];
}

export async function validateSession(
  db: Database,
  rawToken: string | undefined,
): Promise<AuthenticatedContext | null> {
  if (!rawToken) return null;
  const tokenHash = hashToken(rawToken);
  const now = new Date();

  const rows = await db
    .select({
      sessionId: sessions.id,
      mfaVerifiedAt: sessions.mfaVerifiedAt,
      expiresAt: sessions.expiresAt,
      userId: users.id,
      email: users.email,
      fullName: users.fullName,
      mfaEnabled: users.mfaEnabled,
      userStatus: users.status,
    })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(
      and(
        eq(sessions.tokenHash, tokenHash),
        isNull(sessions.revokedAt),
        gt(sessions.expiresAt, now),
      ),
    )
    .limit(1);

  const row = rows[0];
  if (!row || row.userStatus !== "active") {
    return null;
  }

  const staff = await db
    .select({ roleKey: staffRoleAssignments.roleKey })
    .from(staffRoleAssignments)
    .where(eq(staffRoleAssignments.userId, row.userId));

  return {
    user: {
      id: row.userId,
      email: row.email,
      fullName: row.fullName,
      mfaEnabled: row.mfaEnabled,
      status: row.userStatus,
    },
    session: {
      id: row.sessionId,
      mfaVerifiedAt: row.mfaVerifiedAt,
      expiresAt: row.expiresAt,
    },
    staffRoles: staff.map((s) => s.roleKey),
  };
}

export async function revokeSession(
  db: Database,
  sessionId: string,
  actorUserId: string,
  ctx: RequestContext,
): Promise<void> {
  await db
    .update(sessions)
    .set({ revokedAt: new Date() })
    .where(eq(sessions.id, sessionId));

  await recordAuditLog(db, {
    actorUserId,
    action: "auth.logout",
    targetType: "session",
    targetId: sessionId,
    requestId: ctx.requestId,
    ipHash: ctx.ipHash,
  });
}

export async function setupMfa(
  db: Database,
  userId: string,
  mfaEncryptionKey: string,
): Promise<{ secret: string; otpauthUri: string }> {
  const [user] = await db
    .select({ id: users.id, email: users.email })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  if (!user) throw new AuthError("NOT_FOUND", "User not found", 404);

  const secret = generateTotpSecret();
  const encrypted = encryptSecret(secret, mfaEncryptionKey);

  await db
    .update(users)
    .set({ mfaSecretEncrypted: encrypted, updatedAt: new Date() })
    .where(eq(users.id, userId));

  return {
    secret,
    otpauthUri: buildTotpUri(user.email, secret),
  };
}

export async function confirmAndEnableMfa(
  db: Database,
  userId: string,
  sessionId: string,
  totpCode: string,
  mfaEncryptionKey: string,
  ctx: RequestContext,
): Promise<void> {
  const [user] = await db
    .select({ id: users.id, mfaSecretEncrypted: users.mfaSecretEncrypted })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  if (!user || !user.mfaSecretEncrypted) {
    throw new AuthError("MFA_NOT_INITIALIZED", "Run MFA setup before verifying", 400);
  }

  const secret = decryptSecret(user.mfaSecretEncrypted, mfaEncryptionKey);
  if (!verifyTotpCode(secret, totpCode)) {
    throw new AuthError("INVALID_MFA_CODE", "Invalid TOTP verification code", 400);
  }

  const now = new Date();
  await db.transaction(async (tx) => {
    await tx
      .update(users)
      .set({ mfaEnabled: true, updatedAt: now })
      .where(eq(users.id, userId));

    await tx
      .update(sessions)
      .set({ mfaVerifiedAt: now })
      .where(eq(sessions.id, sessionId));

    await tx.insert(auditLogs).values({
      actorUserId: userId,
      action: "auth.mfa_enabled",
      targetType: "user",
      targetId: userId,
      requestId: ctx.requestId,
      ipHash: ctx.ipHash ?? null,
      metadata: {},
    });
  });
}
