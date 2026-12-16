import {
  pgTable,
  uuid,
  varchar,
  text,
  boolean,
  integer,
  timestamp,
  jsonb,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";
import type { CreativeFormat } from "@aarise/contracts";
import { organizations, users } from "./core";

// =============================================================================
// 1. Publisher Profiles
// =============================================================================

export const publisherProfiles = pgTable(
  "publisher_profiles",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    entityType: varchar("entity_type", { length: 32 }).notNull(),
    legalName: varchar("legal_name", { length: 180 }).notNull(),
    displayName: varchar("display_name", { length: 120 }).notNull(),
    countryCode: varchar("country_code", { length: 2 }).notNull(),
    currency: varchar("currency", { length: 3 }).notNull(),
    websiteUrl: varchar("website_url", { length: 500 }),
    publisherCategory: varchar("publisher_category", { length: 64 }).notNull(),
    contactName: varchar("contact_name", { length: 120 }).notNull(),
    contactEmail: varchar("contact_email", { length: 255 }).notNull(),
    contactPhone: varchar("contact_phone", { length: 32 }).notNull(),
    taxId: varchar("tax_id", { length: 64 }),
    addressLine1: varchar("address_line1", { length: 200 }).notNull(),
    city: varchar("city", { length: 100 }).notNull(),
    state: varchar("state", { length: 100 }).notNull(),
    postalCode: varchar("postal_code", { length: 20 }).notNull(),
    verificationStatus: varchar("verification_status", { length: 32 })
      .notNull()
      .default("draft"),
    reviewedBy: uuid("reviewed_by").references(() => users.id, { onDelete: "set null" }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    rejectionReason: text("rejection_reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("publisher_profiles_org_uq").on(table.organizationId)],
);

// =============================================================================
// 2. Publisher Properties & Domain/App Ownership Verification
// =============================================================================

export const publisherProperties = pgTable(
  "publisher_properties",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    propertyType: varchar("property_type", { length: 32 }).notNull(), // website | android_app | ios_app
    displayName: varchar("display_name", { length: 120 }).notNull(),
    domainOrPackage: varchar("domain_or_package", { length: 255 }).notNull(),
    storeUrl: varchar("store_url", { length: 500 }),
    category: varchar("category", { length: 64 }).notNull(),
    audienceContext: varchar("audience_context", { length: 32 }).notNull().default("general"),
    countryCodes: jsonb("country_codes").$type<string[]>().notNull(),
    languages: jsonb("languages").$type<string[]>().notNull(),
    // Independent dimensions
    ownershipVerificationStatus: varchar("ownership_verification_status", { length: 32 })
      .notNull()
      .default("unverified"), // unverified | pending | verified | failed | expired
    approvalStatus: varchar("approval_status", { length: 32 }).notNull().default("draft"), // draft | submitted | under_review | changes_required | approved | rejected | suspended
    isActive: boolean("is_active").notNull().default(false),
    configVersion: integer("config_version").notNull().default(1),
    reviewedBy: uuid("reviewed_by").references(() => users.id, { onDelete: "set null" }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    rejectionReason: text("rejection_reason"),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("pub_properties_org_type_domain_uq").on(
      table.organizationId,
      table.propertyType,
      table.domainOrPackage,
    ),
    index("pub_properties_org_idx").on(table.organizationId),
    index("pub_properties_approval_idx").on(table.approvalStatus),
  ],
);

export const propertyVerificationChallenges = pgTable(
  "property_verification_challenges",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    propertyId: uuid("property_id")
      .notNull()
      .references(() => publisherProperties.id, { onDelete: "cascade" }),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    method: varchar("method", { length: 32 }).notNull(),
    token: varchar("token", { length: 128 }).notNull(),
    tokenHash: varchar("token_hash", { length: 128 }).notNull(),
    expectedLocation: varchar("expected_location", { length: 500 }).notNull(),
    status: varchar("status", { length: 32 }).notNull().default("pending"), // pending | verified | failed | expired
    attemptCount: integer("attempt_count").notNull().default(0),
    lastAttemptAt: timestamp("last_attempt_at", { withTimezone: true }),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    failureReason: text("failure_reason"),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("prop_verif_token_hash_uq").on(table.tokenHash),
    index("prop_verif_property_idx").on(table.propertyId, table.createdAt),
  ],
);

// =============================================================================
// 3. Ad Units & Content/Advertiser Restrictions
// =============================================================================

export const adUnits = pgTable(
  "ad_units",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    propertyId: uuid("property_id")
      .notNull()
      .references(() => publisherProperties.id, { onDelete: "cascade" }),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 120 }).notNull(),
    placementType: varchar("placement_type", { length: 32 }).notNull(),
    supportedFormats: jsonb("supported_formats").$type<CreativeFormat[]>().notNull(),
    width: integer("width").notNull().default(0),
    height: integer("height").notNull().default(0),
    isResponsive: boolean("is_responsive").notNull().default(true),
    deviceTargets: jsonb("device_targets").$type<string[]>().notNull(),
    label: varchar("label", { length: 32 }).notNull().default("Sponsored"),
    description: varchar("description", { length: 300 }),
    testModeEnabled: boolean("test_mode_enabled").notNull().default(true),
    approvalStatus: varchar("approval_status", { length: 32 }).notNull().default("draft"), // draft | submitted | approved | rejected | archived
    isActive: boolean("is_active").notNull().default(false),
    configVersion: integer("config_version").notNull().default(1),
    reviewedBy: uuid("reviewed_by").references(() => users.id, { onDelete: "set null" }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    rejectionReason: text("rejection_reason"),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("ad_units_org_idx").on(table.organizationId),
    index("ad_units_property_idx").on(table.propertyId),
  ],
);

export const propertyRestrictions = pgTable(
  "property_restrictions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    propertyId: uuid("property_id")
      .notNull()
      .references(() => publisherProperties.id, { onDelete: "cascade" }),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    blockedCategories: jsonb("blocked_categories").$type<string[]>().notNull().default([]),
    blockedAdvertiserOrgIds: jsonb("blocked_advertiser_org_ids")
      .$type<string[]>()
      .notNull()
      .default([]),
    allowedFormats: jsonb("allowed_formats").$type<CreativeFormat[]>().notNull(),
    sensitiveCategoriesBlocked: boolean("sensitive_categories_blocked").notNull().default(true),
    updatedBy: uuid("updated_by").references(() => users.id, { onDelete: "set null" }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("prop_restrictions_prop_uq").on(table.propertyId)],
);

export const adUnitRestrictions = pgTable(
  "ad_unit_restrictions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    adUnitId: uuid("ad_unit_id")
      .notNull()
      .references(() => adUnits.id, { onDelete: "cascade" }),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    blockedCategories: jsonb("blocked_categories").$type<string[]>().notNull().default([]),
    blockedAdvertiserOrgIds: jsonb("blocked_advertiser_org_ids")
      .$type<string[]>()
      .notNull()
      .default([]),
    allowedFormats: jsonb("allowed_formats").$type<CreativeFormat[]>().notNull(),
    updatedBy: uuid("updated_by").references(() => users.id, { onDelete: "set null" }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("ad_unit_restrictions_unit_uq").on(table.adUnitId)],
);
