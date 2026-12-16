import { and, desc, eq, isNull } from "drizzle-orm";
import type {
  CreateOrganizationRequest,
  InviteMemberRequest,
  UpdateMemberRequest,
} from "@aarise/contracts";
import { PERMISSIONS } from "@aarise/contracts";
import {
  auditLogs,
  marketEnablement,
  organizationInvitations,
  organizationMemberships,
  organizations,
  users,
  type Database,
} from "@aarise/database";
import { generateOpaqueToken, hashToken } from "./crypto";
import { AuthError, getOrgRolePermissions, requireOrgPermission } from "./rbac";
import type { RequestContext } from "./service";

export async function getUserOrganizations(db: Database, userId: string) {
  return db
    .select({
      organizationId: organizations.id,
      legalName: organizations.legalName,
      displayName: organizations.displayName,
      entityType: organizations.entityType,
      countryCode: organizations.countryCode,
      status: organizations.status,
      capabilities: organizations.capabilities,
      publisherOwnershipType: organizations.publisherOwnershipType,
      roleKey: organizationMemberships.roleKey,
      membershipStatus: organizationMemberships.membershipStatus,
    })
    .from(organizationMemberships)
    .innerJoin(organizations, eq(organizationMemberships.organizationId, organizations.id))
    .where(
      and(
        eq(organizationMemberships.userId, userId),
        eq(organizationMemberships.membershipStatus, "active"),
      ),
    );
}

export async function getOrgMembership(
  db: Database,
  organizationId: string,
  userId: string,
) {
  const [membership] = await db
    .select()
    .from(organizationMemberships)
    .where(
      and(
        eq(organizationMemberships.organizationId, organizationId),
        eq(organizationMemberships.userId, userId),
      ),
    )
    .limit(1);
  return membership ?? null;
}

export async function getOrganizationForMember(
  db: Database,
  organizationId: string,
  userId: string,
) {
  const membership = await getOrgMembership(db, organizationId, userId);
  requireOrgPermission(membership, PERMISSIONS.ORG_READ);

  const [org] = await db
    .select()
    .from(organizations)
    .where(eq(organizations.id, organizationId))
    .limit(1);

  if (!org) {
    throw new AuthError("NOT_FOUND", "Organization not found", 404);
  }

  return {
    organization: org,
    membership: membership!,
    permissions: getOrgRolePermissions(membership!.roleKey),
  };
}

export async function createOrganization(
  db: Database,
  userId: string,
  input: CreateOrganizationRequest,
  ctx: RequestContext,
) {
  // Verify market enablement for the requested country
  const [market] = await db
    .select()
    .from(marketEnablement)
    .where(eq(marketEnablement.countryCode, input.countryCode))
    .limit(1);

  if (!market || !market.isEnabled) {
    throw new AuthError(
      "MARKET_DISABLED",
      `Country ${input.countryCode} is not enabled for onboarding`,
      403,
    );
  }

  if (input.capabilities.includes("advertiser") && !market.advertiserOnboardingAllowed) {
    throw new AuthError(
      "MARKET_ADVERTISER_DISABLED",
      `Advertiser onboarding is disabled in ${input.countryCode}`,
      403,
    );
  }

  if (input.capabilities.includes("publisher") && !market.publisherOnboardingAllowed) {
    throw new AuthError(
      "MARKET_PUBLISHER_DISABLED",
      `Publisher onboarding is disabled in ${input.countryCode}`,
      403,
    );
  }

  const dedupedCapabilities = Array.from(new Set(input.capabilities));

  return db.transaction(async (tx) => {
    const [org] = await tx
      .insert(organizations)
      .values({
        legalName: input.legalName.trim(),
        displayName: input.displayName.trim(),
        entityType: input.entityType,
        countryCode: input.countryCode,
        capabilities: dedupedCapabilities,
        publisherOwnershipType: input.publisherOwnershipType ?? "third_party",
      })
      .returning();

    if (!org) throw new Error("Failed to create organization");

    const now = new Date();
    const [membership] = await tx
      .insert(organizationMemberships)
      .values({
        organizationId: org.id,
        userId,
        roleKey: "owner",
        membershipStatus: "active",
        joinedAt: now,
      })
      .returning();

    await tx.insert(auditLogs).values({
      actorUserId: userId,
      organizationId: org.id,
      action: "org.created",
      targetType: "organization",
      targetId: org.id,
      requestId: ctx.requestId,
      ipHash: ctx.ipHash ?? null,
      metadata: {
        countryCode: org.countryCode,
        capabilities: org.capabilities,
      },
    });

    return { organization: org, membership: membership! };
  });
}

export async function listOrganizationMembers(
  db: Database,
  organizationId: string,
  actorUserId: string,
) {
  const actorMembership = await getOrgMembership(db, organizationId, actorUserId);
  requireOrgPermission(actorMembership, PERMISSIONS.ORG_READ);

  return db
    .select({
      membershipId: organizationMemberships.id,
      userId: users.id,
      email: users.email,
      fullName: users.fullName,
      roleKey: organizationMemberships.roleKey,
      membershipStatus: organizationMemberships.membershipStatus,
      joinedAt: organizationMemberships.joinedAt,
    })
    .from(organizationMemberships)
    .innerJoin(users, eq(organizationMemberships.userId, users.id))
    .where(eq(organizationMemberships.organizationId, organizationId));
}

export async function inviteOrganizationMember(
  db: Database,
  organizationId: string,
  actorUserId: string,
  input: InviteMemberRequest,
  ctx: RequestContext,
) {
  const actorMembership = await getOrgMembership(db, organizationId, actorUserId);
  requireOrgPermission(actorMembership, PERMISSIONS.ORG_MEMBERS_INVITE);

  const normalizedEmail = input.email.trim().toLowerCase();
  const rawToken = generateOpaqueToken();
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + 1000 * 60 * 60 * 24 * 7); // 7 days

  const [invitation] = await db.transaction(async (tx) => {
    const inserted = await tx
      .insert(organizationInvitations)
      .values({
        organizationId,
        email: normalizedEmail,
        roleKey: input.role,
        tokenHash,
        invitedBy: actorUserId,
        expiresAt,
      })
      .returning();

    await tx.insert(auditLogs).values({
      actorUserId,
      organizationId,
      action: "org.member_invited",
      targetType: "organization_invitation",
      targetId: inserted[0]?.id ?? null,
      requestId: ctx.requestId,
      ipHash: ctx.ipHash ?? null,
      metadata: { email: normalizedEmail, role: input.role },
    });

    return inserted;
  });

  return {
    invitationId: invitation!.id,
    invitationToken: rawToken,
    expiresAt: invitation!.expiresAt,
  };
}

export async function acceptOrganizationInvitation(
  db: Database,
  userId: string,
  userEmail: string,
  rawToken: string,
  ctx: RequestContext,
) {
  const tokenHash = hashToken(rawToken);
  const [invite] = await db
    .select()
    .from(organizationInvitations)
    .where(
      and(
        eq(organizationInvitations.tokenHash, tokenHash),
        isNull(organizationInvitations.acceptedAt),
      ),
    )
    .limit(1);

  if (!invite) {
    throw new AuthError("INVALID_INVITATION", "Invitation is invalid or already used", 404);
  }
  if (invite.expiresAt <= new Date()) {
    throw new AuthError("INVITATION_EXPIRED", "Invitation has expired", 410);
  }
  if (invite.email.toLowerCase() !== userEmail.toLowerCase()) {
    throw new AuthError(
      "INVITATION_EMAIL_MISMATCH",
      "Invitation was issued for a different email address",
      403,
    );
  }

  return db.transaction(async (tx) => {
    const now = new Date();
    await tx
      .update(organizationInvitations)
      .set({ acceptedAt: now })
      .where(eq(organizationInvitations.id, invite.id));

    const existing = await tx
      .select()
      .from(organizationMemberships)
      .where(
        and(
          eq(organizationMemberships.organizationId, invite.organizationId),
          eq(organizationMemberships.userId, userId),
        ),
      )
      .limit(1);

    let membership;
    if (existing[0]) {
      const [updated] = await tx
        .update(organizationMemberships)
        .set({
          roleKey: invite.roleKey,
          membershipStatus: "active",
          joinedAt: existing[0].joinedAt ?? now,
          updatedAt: now,
        })
        .where(eq(organizationMemberships.id, existing[0].id))
        .returning();
      membership = updated!;
    } else {
      const [inserted] = await tx
        .insert(organizationMemberships)
        .values({
          organizationId: invite.organizationId,
          userId,
          roleKey: invite.roleKey,
          membershipStatus: "active",
          invitedBy: invite.invitedBy,
          joinedAt: now,
        })
        .returning();
      membership = inserted!;
    }

    await tx.insert(auditLogs).values({
      actorUserId: userId,
      organizationId: invite.organizationId,
      action: "org.member_joined",
      targetType: "organization_membership",
      targetId: membership.id,
      requestId: ctx.requestId,
      ipHash: ctx.ipHash ?? null,
      metadata: { role: invite.roleKey },
    });

    return membership;
  });
}

export async function updateOrganizationMember(
  db: Database,
  organizationId: string,
  memberId: string,
  actorUserId: string,
  input: UpdateMemberRequest,
  ctx: RequestContext,
) {
  const actorMembership = await getOrgMembership(db, organizationId, actorUserId);
  requireOrgPermission(actorMembership, PERMISSIONS.ORG_MEMBERS_MANAGE);

  const [target] = await db
    .select()
    .from(organizationMemberships)
    .where(
      and(
        eq(organizationMemberships.id, memberId),
        eq(organizationMemberships.organizationId, organizationId),
      ),
    )
    .limit(1);

  if (!target) {
    throw new AuthError("NOT_FOUND", "Organization member not found", 404);
  }

  // Prevent removing/demoting the last active owner
  if (
    target.roleKey === "owner" &&
    ((input.role && input.role !== "owner") || (input.status && input.status !== "active"))
  ) {
    const owners = await db
      .select({ id: organizationMemberships.id })
      .from(organizationMemberships)
      .where(
        and(
          eq(organizationMemberships.organizationId, organizationId),
          eq(organizationMemberships.roleKey, "owner"),
          eq(organizationMemberships.membershipStatus, "active"),
        ),
      );
    if (owners.length <= 1) {
      throw new AuthError(
        "LAST_OWNER_PROTECTED",
        "Cannot demote or remove the last active organization owner",
        409,
      );
    }
  }

  const [updated] = await db.transaction(async (tx) => {
    const rows = await tx
      .update(organizationMemberships)
      .set({
        roleKey: input.role ?? target.roleKey,
        membershipStatus: input.status ?? target.membershipStatus,
        updatedAt: new Date(),
      })
      .where(eq(organizationMemberships.id, target.id))
      .returning();

    await tx.insert(auditLogs).values({
      actorUserId,
      organizationId,
      action: "org.member_updated",
      targetType: "organization_membership",
      targetId: target.id,
      requestId: ctx.requestId,
      ipHash: ctx.ipHash ?? null,
      metadata: {
        previousRole: target.roleKey,
        newRole: input.role ?? target.roleKey,
        previousStatus: target.membershipStatus,
        newStatus: input.status ?? target.membershipStatus,
      },
    });

    return rows;
  });

  return updated!;
}

export async function listOrganizationAuditLogs(
  db: Database,
  organizationId: string,
  actorUserId: string,
  limit = 50,
) {
  const actorMembership = await getOrgMembership(db, organizationId, actorUserId);
  requireOrgPermission(actorMembership, PERMISSIONS.ORG_AUDIT_READ);

  return db
    .select()
    .from(auditLogs)
    .where(eq(auditLogs.organizationId, organizationId))
    .orderBy(desc(auditLogs.createdAt))
    .limit(Math.min(Math.max(limit, 1), 100));
}
