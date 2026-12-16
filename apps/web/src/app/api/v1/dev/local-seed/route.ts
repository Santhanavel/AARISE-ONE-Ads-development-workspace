import { eq } from "drizzle-orm";
import { loadConfig } from "@aarise/config";
import {
  organizations,
  organizationMemberships,
  staffRoleAssignments,
  users,
} from "@aarise/database";
import {
  AuthError,
  computeTotpCode,
  encryptSecret,
  hashPassword,
} from "@aarise/auth";
import { STAFF_ROLES } from "@aarise/contracts";
import { buildRequestContext, getDb, jsonError, jsonSuccess } from "@/lib/server";

const DEV_ADMIN_TOTP_SECRET = "JBSWY3DPEHPK3PXP";

async function ensureUser(
  db: Awaited<ReturnType<typeof getDb>>,
  email: string,
  fullName: string,
  password: string,
  mfaSecret?: string,
  mfaKey?: string,
) {
  const [existing] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  if (existing) return existing;

  const passwordHash = await hashPassword(password);
  const [created] = await db
    .insert(users)
    .values({
      email,
      fullName,
      passwordHash,
      mfaEnabled: Boolean(mfaSecret),
      mfaSecretEncrypted:
        mfaSecret && mfaKey ? encryptSecret(mfaSecret, mfaKey) : null,
    })
    .returning();
  return created!;
}

async function ensureOrg(
  db: Awaited<ReturnType<typeof getDb>>,
  userId: string,
  legalName: string,
  displayName: string,
  capabilities: ("advertiser" | "publisher")[],
  publisherOwnershipType: "first_party" | "third_party" = "third_party",
) {
  const existing = await db
    .select({ orgId: organizations.id })
    .from(organizationMemberships)
    .innerJoin(organizations, eq(organizationMemberships.organizationId, organizations.id))
    .where(eq(organizationMemberships.userId, userId))
    .limit(1);

  if (existing[0]) {
    if (publisherOwnershipType === "first_party") {
      await db
        .update(organizations)
        .set({ publisherOwnershipType: "first_party" })
        .where(eq(organizations.id, existing[0].orgId));
    }
    return existing[0].orgId;
  }

  const [org] = await db
    .insert(organizations)
    .values({
      legalName,
      displayName,
      entityType: "business",
      countryCode: "IN",
      capabilities,
      publisherOwnershipType,
    })
    .returning();

  await db.insert(organizationMemberships).values({
    organizationId: org!.id,
    userId,
    roleKey: "owner",
    membershipStatus: "active",
    joinedAt: new Date(),
  });

  return org!.id;
}

export async function POST(req: Request) {
  const config = loadConfig();
  const ctx = buildRequestContext(req, config);
  try {
    if (config.APP_ENV !== "development" || !config.SANDBOX_MODE) {
      throw new AuthError("NOT_FOUND", "Endpoint not available", 404);
    }

    const db = await getDb(config);

    // 1. Local Super Admin (MFA enabled with dev TOTP secret)
    const admin = await ensureUser(
      db,
      "admin@aarise.local",
      "Local Super Admin",
      "AdminPass123!",
      DEV_ADMIN_TOTP_SECRET,
      config.MFA_ENCRYPTION_KEY,
    );
    for (const roleKey of STAFF_ROLES) {
      await db
        .insert(staffRoleAssignments)
        .values({ userId: admin.id, roleKey })
        .onConflictDoNothing();
    }

    // 2. Account A — Advertiser
    const adv = await ensureUser(
      db,
      "advertiser@aarise.local",
      "Acme Advertiser",
      "AdvPass123!",
    );
    const advOrgId = await ensureOrg(
      db,
      adv.id,
      "Acme EdTech Pvt Ltd",
      "Acme EdTech",
      ["advertiser"],
    );

    // 3. Account B — External Publisher
    const pub = await ensureUser(
      db,
      "publisher@aarise.local",
      "External Publisher",
      "PubPass123!",
    );
    const pubOrgId = await ensureOrg(
      db,
      pub.id,
      "TechBlog Media Pvt Ltd",
      "TechBlog Media",
      ["publisher"],
    );

    // 4. Account C — IWin First-Party Publisher
    const iwin = await ensureUser(
      db,
      "iwin@aarise.local",
      "IWin Publisher",
      "IwinPass123!",
    );
    const iwinOrgId = await ensureOrg(
      db,
      iwin.id,
      "IWin Learning Pvt Ltd",
      "IWin Learning",
      ["publisher"],
      "first_party",
    );

    const currentTotp = computeTotpCode(
      DEV_ADMIN_TOTP_SECRET,
      Math.floor(Date.now() / 30_000),
    );

    return jsonSuccess(
      {
        seeded: true,
        accounts: {
          superAdmin: {
            email: "admin@aarise.local",
            totpSecret: DEV_ADMIN_TOTP_SECRET,
            currentTotp,
          },
          advertiser: { email: "advertiser@aarise.local", orgId: advOrgId },
          externalPublisher: { email: "publisher@aarise.local", orgId: pubOrgId },
          iwinPublisher: { email: "iwin@aarise.local", orgId: iwinOrgId },
        },
      },
      200,
      ctx.requestId,
    );
  } catch (err) {
    return jsonError(err, ctx.requestId);
  }
}
