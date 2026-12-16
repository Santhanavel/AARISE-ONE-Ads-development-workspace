import {
  pgTable,
  uuid,
  varchar,
  text,
  integer,
  timestamp,
  jsonb,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";
import type { CampaignTargeting } from "@aarise/contracts";
import { organizations, users } from "./core";

// =============================================================================
// 1. Advertiser Profiles & Verification
// =============================================================================

export const advertiserProfiles = pgTable(
  "advertiser_profiles",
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
    websiteUrl: varchar("website_url", { length: 500 }).notNull(),
    businessCategory: varchar("business_category", { length: 100 }).notNull(),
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
      .default("draft"), // draft | pending_review | approved | rejected | resubmission_required
    reviewedBy: uuid("reviewed_by").references(() => users.id, { onDelete: "set null" }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    rejectionReason: text("rejection_reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("advertiser_profiles_org_uq").on(table.organizationId)],
);

export const advertiserVerificationDocuments = pgTable(
  "advertiser_verification_documents",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    advertiserProfileId: uuid("advertiser_profile_id")
      .notNull()
      .references(() => advertiserProfiles.id, { onDelete: "cascade" }),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    documentType: varchar("document_type", { length: 64 }).notNull(),
    fileName: varchar("file_name", { length: 255 }).notNull(),
    mimeType: varchar("mime_type", { length: 100 }).notNull(),
    fileSizeBytes: integer("file_size_bytes").notNull(),
    storageKey: varchar("storage_key", { length: 500 }).notNull(),
    checksumSha256: varchar("checksum_sha256", { length: 64 }).notNull(),
    scanStatus: varchar("scan_status", { length: 32 }).notNull().default("scanned_clean"),
    uploadedBy: uuid("uploaded_by")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("adv_docs_org_idx").on(table.organizationId)],
);

// =============================================================================
// 2. Campaigns, Versions & Budget History
// =============================================================================

export const campaigns = pgTable(
  "campaigns",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 140 }).notNull(),
    objective: varchar("objective", { length: 32 }).notNull(),
    pricingModel: varchar("pricing_model", { length: 32 }).notNull(),
    currency: varchar("currency", { length: 3 }).notNull(),
    unitPriceMinor: integer("unit_price_minor").notNull(),
    totalBudgetMinor: integer("total_budget_minor").notNull(),
    dailyBudgetMinor: integer("daily_budget_minor"),
    fixedPlacementRef: varchar("fixed_placement_ref", { length: 120 }),
    startAt: timestamp("start_at", { withTimezone: true }).notNull(),
    endAt: timestamp("end_at", { withTimezone: true }).notNull(),
    timezone: varchar("timezone", { length: 64 }).notNull(),
    targeting: jsonb("targeting").$type<CampaignTargeting>().notNull(),
    // Independent state dimensions
    approvalStatus: varchar("approval_status", { length: 32 }).notNull().default("draft"),
    fundingStatus: varchar("funding_status", { length: 32 }).notNull().default("unfunded"),
    activationStatus: varchar("activation_status", { length: 32 }).notNull().default("inactive"),
    emergencyPauseStatus: varchar("emergency_pause_status", { length: 32 })
      .notNull()
      .default("none"),
    currentVersion: integer("current_version").notNull().default(1),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("campaigns_org_created_idx").on(table.organizationId, table.createdAt),
    index("campaigns_approval_idx").on(table.approvalStatus),
  ],
);

export const campaignVersions = pgTable(
  "campaign_versions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "cascade" }),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    versionNumber: integer("version_number").notNull(),
    snapshot: jsonb("snapshot").$type<Record<string, unknown>>().notNull(),
    approvalStatus: varchar("approval_status", { length: 32 }).notNull(),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("campaign_versions_uq").on(table.campaignId, table.versionNumber),
  ],
);

export const campaignBudgetHistory = pgTable(
  "campaign_budget_history",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "cascade" }),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    previousTotalMinor: integer("previous_total_minor"),
    newTotalMinor: integer("new_total_minor").notNull(),
    previousDailyMinor: integer("previous_daily_minor"),
    newDailyMinor: integer("new_daily_minor"),
    currency: varchar("currency", { length: 3 }).notNull(),
    changedBy: uuid("changed_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    reason: varchar("reason", { length: 240 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("campaign_budget_hist_idx").on(table.campaignId, table.createdAt)],
);

// =============================================================================
// 3. Creatives, Assets & Moderation Reviews
// =============================================================================

export const creativeAssets = pgTable(
  "creative_assets",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    fileName: varchar("file_name", { length: 255 }).notNull(),
    mimeType: varchar("mime_type", { length: 100 }).notNull(),
    fileSizeBytes: integer("file_size_bytes").notNull(),
    width: integer("width").notNull(),
    height: integer("height").notNull(),
    storageKey: varchar("storage_key", { length: 500 }).notNull(),
    checksumSha256: varchar("checksum_sha256", { length: 64 }).notNull(),
    scanStatus: varchar("scan_status", { length: 32 }).notNull().default("scanned_clean"),
    uploadedBy: uuid("uploaded_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("creative_assets_org_idx").on(table.organizationId)],
);

export const creatives = pgTable(
  "creatives",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 120 }).notNull(),
    format: varchar("format", { length: 32 }).notNull(),
    approvalStatus: varchar("approval_status", { length: 32 }).notNull().default("draft"),
    currentVersion: integer("current_version").notNull().default(1),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("creatives_org_idx").on(table.organizationId),
    index("creatives_campaign_idx").on(table.campaignId),
  ],
);

export const creativeVersions = pgTable(
  "creative_versions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    creativeId: uuid("creative_id")
      .notNull()
      .references(() => creatives.id, { onDelete: "cascade" }),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    versionNumber: integer("version_number").notNull(),
    headline: varchar("headline", { length: 90 }).notNull(),
    body: varchar("body", { length: 240 }).notNull(),
    ctaText: varchar("cta_text", { length: 32 }).notNull(),
    destinationUrl: varchar("destination_url", { length: 1000 }).notNull(),
    assetId: uuid("asset_id").references(() => creativeAssets.id, { onDelete: "set null" }),
    checksumSha256: varchar("checksum_sha256", { length: 64 }).notNull(),
    approvalStatus: varchar("approval_status", { length: 32 }).notNull().default("draft"),
    rejectionReason: text("rejection_reason"),
    reviewedBy: uuid("reviewed_by").references(() => users.id, { onDelete: "set null" }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("creative_versions_uq").on(table.creativeId, table.versionNumber),
  ],
);

export const moderationReviews = pgTable(
  "moderation_reviews",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    entityType: varchar("entity_type", { length: 32 }).notNull(), // advertiser_profile | campaign | creative
    entityId: uuid("entity_id").notNull(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    versionNumber: integer("version_number"),
    decision: varchar("decision", { length: 32 }).notNull(), // approve | reject | request_changes
    reasonCode: varchar("reason_code", { length: 64 }).notNull(),
    notes: text("notes").notNull(),
    reviewerUserId: uuid("reviewer_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("moderation_reviews_entity_idx").on(table.entityType, table.entityId, table.createdAt),
    index("moderation_reviews_org_idx").on(table.organizationId, table.createdAt),
  ],
);
