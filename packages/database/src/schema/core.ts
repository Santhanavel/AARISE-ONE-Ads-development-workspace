import {
  pgTable,
  uuid,
  varchar,
  text,
  boolean,
  timestamp,
  jsonb,
  integer,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";
import type { OrganizationCapability, PublisherOwnershipType } from "@aarise/contracts";

// =============================================================================
// 1. Identity & Sessions
// =============================================================================

export const users = pgTable(
  "users",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    email: varchar("email", { length: 255 }).notNull(),
    fullName: varchar("full_name", { length: 120 }).notNull(),
    passwordHash: text("password_hash").notNull(),
    emailVerifiedAt: timestamp("email_verified_at", { withTimezone: true }),
    mfaEnabled: boolean("mfa_enabled").notNull().default(false),
    mfaSecretEncrypted: text("mfa_secret_encrypted"),
    status: varchar("status", { length: 32 }).notNull().default("active"), // active | suspended | closed
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("users_email_uq").on(table.email)],
);

export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: varchar("token_hash", { length: 128 }).notNull(),
    ipHash: varchar("ip_hash", { length: 128 }),
    userAgent: varchar("user_agent", { length: 512 }),
    mfaVerifiedAt: timestamp("mfa_verified_at", { withTimezone: true }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("sessions_token_hash_uq").on(table.tokenHash),
    index("sessions_user_id_idx").on(table.userId),
  ],
);

// =============================================================================
// 2. Organizations, Memberships, Invitations & RBAC
// =============================================================================

export const organizations = pgTable(
  "organizations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    legalName: varchar("legal_name", { length: 180 }).notNull(),
    displayName: varchar("display_name", { length: 120 }).notNull(),
    entityType: varchar("entity_type", { length: 32 }).notNull(), // individual | business
    countryCode: varchar("country_code", { length: 2 }).notNull(),
    status: varchar("status", { length: 32 }).notNull().default("active"), // active | restricted | suspended | closed
    capabilities: jsonb("capabilities").$type<OrganizationCapability[]>().notNull(),
    publisherOwnershipType: varchar("publisher_ownership_type", { length: 32 })
      .$type<PublisherOwnershipType>()
      .notNull()
      .default("third_party"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("organizations_country_idx").on(table.countryCode)],
);

export const organizationMemberships = pgTable(
  "organization_memberships",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    roleKey: varchar("role_key", { length: 64 }).notNull(),
    membershipStatus: varchar("membership_status", { length: 32 }).notNull().default("active"), // invited | active | suspended | removed
    invitedBy: uuid("invited_by").references(() => users.id, { onDelete: "set null" }),
    joinedAt: timestamp("joined_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("org_memberships_org_user_uq").on(table.organizationId, table.userId),
    index("org_memberships_user_idx").on(table.userId),
  ],
);

export const organizationInvitations = pgTable(
  "organization_invitations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    email: varchar("email", { length: 255 }).notNull(),
    roleKey: varchar("role_key", { length: 64 }).notNull(),
    tokenHash: varchar("token_hash", { length: 128 }).notNull(),
    invitedBy: uuid("invited_by")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("org_invitations_token_hash_uq").on(table.tokenHash),
    index("org_invitations_org_email_idx").on(table.organizationId, table.email),
  ],
);

export const staffRoleAssignments = pgTable(
  "staff_role_assignments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    roleKey: varchar("role_key", { length: 64 }).notNull(),
    grantedBy: uuid("granted_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("staff_roles_user_role_uq").on(table.userId, table.roleKey),
    index("staff_roles_user_idx").on(table.userId),
  ],
);

// =============================================================================
// 3. Audit Logs (Append-Only Security & Governance Trail)
// =============================================================================

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    actorUserId: uuid("actor_user_id").references(() => users.id, { onDelete: "set null" }),
    organizationId: uuid("organization_id").references(() => organizations.id, {
      onDelete: "set null",
    }),
    action: varchar("action", { length: 120 }).notNull(),
    targetType: varchar("target_type", { length: 64 }).notNull(),
    targetId: varchar("target_id", { length: 128 }),
    requestId: varchar("request_id", { length: 128 }).notNull(),
    ipHash: varchar("ip_hash", { length: 128 }),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("audit_logs_org_created_idx").on(table.organizationId, table.createdAt),
    index("audit_logs_actor_created_idx").on(table.actorUserId, table.createdAt),
  ],
);

// =============================================================================
// 4. Market Enablement & Financial Foundation (Sandbox-First)
// =============================================================================

export const marketEnablement = pgTable("market_enablement", {
  countryCode: varchar("country_code", { length: 2 }).primaryKey(),
  countryName: varchar("country_name", { length: 100 }).notNull(),
  isEnabled: boolean("is_enabled").notNull().default(false),
  advertiserOnboardingAllowed: boolean("advertiser_onboarding_allowed").notNull().default(false),
  publisherOnboardingAllowed: boolean("publisher_onboarding_allowed").notNull().default(false),
  deliveryAllowed: boolean("delivery_allowed").notNull().default(false),
  defaultCurrency: varchar("default_currency", { length: 3 }).notNull().default("INR"),
  supportedCurrencies: jsonb("supported_currencies").$type<string[]>().notNull().default([]),
  livePaymentsEnabled: boolean("live_payments_enabled").notNull().default(false),
  livePayoutsEnabled: boolean("live_payouts_enabled").notNull().default(false),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const revenueShareAgreements = pgTable(
  "revenue_share_agreements",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    scopeType: varchar("scope_type", { length: 32 }).notNull(), // global | organization | property | placement
    scopeId: uuid("scope_id"),
    publisherShareBps: integer("publisher_share_bps").notNull(), // e.g., 7000 = 70.00%
    platformShareBps: integer("platform_share_bps").notNull(), // e.g., 3000 = 30.00%
    currency: varchar("currency", { length: 3 }).notNull().default("INR"),
    effectiveFrom: timestamp("effective_from", { withTimezone: true }).notNull(),
    effectiveTo: timestamp("effective_to", { withTimezone: true }),
    isSandbox: boolean("is_sandbox").notNull().default(true),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("rev_share_scope_effective_idx").on(
      table.scopeType,
      table.scopeId,
      table.effectiveFrom,
    ),
  ],
);
