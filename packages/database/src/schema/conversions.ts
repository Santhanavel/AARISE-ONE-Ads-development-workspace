import {
  pgTable,
  uuid,
  varchar,
  boolean,
  integer,
  bigint,
  timestamp,
  jsonb,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";
import { campaigns, creatives } from "./advertiser";
import { organizations } from "./core";
import { adDecisions } from "./delivery";
import { adUnits } from "./publisher";

export const clickReferences = pgTable(
  "click_references",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    refHash: varchar("ref_hash", { length: 64 }).notNull(),
    deliveryId: uuid("delivery_id")
      .notNull()
      .references(() => adDecisions.deliveryId, { onDelete: "restrict" }),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "restrict" }),
    creativeId: uuid("creative_id")
      .notNull()
      .references(() => creatives.id, { onDelete: "restrict" }),
    adUnitId: uuid("ad_unit_id")
      .notNull()
      .references(() => adUnits.id, { onDelete: "restrict" }),
    advertiserOrgId: uuid("advertiser_org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "restrict" }),
    placementContext: varchar("placement_context", { length: 64 }).notNull().default("general"),
    isTest: boolean("is_test").notNull().default(true),
    clickedAt: timestamp("clicked_at", { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("click_references_ref_hash_uq").on(table.refHash),
    index("click_references_delivery_idx").on(table.deliveryId),
    index("click_references_adv_idx").on(table.advertiserOrgId, table.clickedAt),
    index("click_references_expires_idx").on(table.expiresAt),
  ],
);

export const conversionPixels = pgTable(
  "conversion_pixels",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    advertiserOrgId: uuid("advertiser_org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "restrict" }),
    name: varchar("name", { length: 120 }).notNull(),
    allowedOrigins: jsonb("allowed_origins").$type<string[]>().notNull().default([]),
    trackingPurpose: varchar("tracking_purpose", { length: 64 })
      .notNull()
      .default("conversion_measurement"),
    clickAttributionDays: integer("click_attribution_days").notNull().default(7),
    allowedCapiBases: jsonb("allowed_capi_bases")
      .$type<string[]>()
      .notNull()
      .default(["opt_in"]),
    status: varchar("status", { length: 24 }).notNull().default("active"),
    lastActivityAt: timestamp("last_activity_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("conversion_pixels_org_idx").on(table.advertiserOrgId, table.status)],
);

export const conversionApiKeys = pgTable(
  "conversion_api_keys",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    advertiserOrgId: uuid("advertiser_org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "restrict" }),
    pixelId: uuid("pixel_id")
      .notNull()
      .references(() => conversionPixels.id, { onDelete: "restrict" }),
    keyPrefix: varchar("key_prefix", { length: 20 }).notNull(),
    keyHash: varchar("key_hash", { length: 64 }).notNull(),
    status: varchar("status", { length: 24 }).notNull().default("active"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("conversion_api_keys_hash_uq").on(table.keyHash),
    index("conversion_api_keys_pixel_idx").on(table.pixelId, table.status),
    index("conversion_api_keys_adv_idx").on(table.advertiserOrgId, table.status),
  ],
);

export const consentRevocations = pgTable(
  "consent_revocations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    advertiserOrgId: uuid("advertiser_org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "restrict" }),
    pixelId: uuid("pixel_id")
      .notNull()
      .references(() => conversionPixels.id, { onDelete: "restrict" }),
    subjectHash: varchar("subject_hash", { length: 64 }).notNull(),
    reason: varchar("reason", { length: 120 }).notNull().default("user_withdrawn"),
    revokedAt: timestamp("revoked_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("consent_revocations_uq").on(
      table.advertiserOrgId,
      table.pixelId,
      table.subjectHash,
    ),
  ],
);

export const conversionEvents = pgTable(
  "conversion_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    advertiserOrgId: uuid("advertiser_org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "restrict" }),
    pixelId: uuid("pixel_id")
      .notNull()
      .references(() => conversionPixels.id, { onDelete: "restrict" }),
    eventId: varchar("event_id", { length: 128 }).notNull(),
    eventName: varchar("event_name", { length: 64 }).notNull(),
    initialSource: varchar("initial_source", { length: 16 }).notNull(),
    reconciledSources: jsonb("reconciled_sources").$type<string[]>().notNull().default([]),
    verifiedByCapi: boolean("verified_by_capi").notNull().default(false),
    valueMinor: bigint("value_minor", { mode: "number" }).notNull().default(0),
    currency: varchar("currency", { length: 3 }).notNull().default("INR"),
    consentStatus: varchar("consent_status", { length: 32 }).notNull(),
    consentBasis: varchar("consent_basis", { length: 32 }).notNull(),
    consentVersion: varchar("consent_version", { length: 32 }).notNull(),
    clickReferenceId: uuid("click_reference_id").references(() => clickReferences.id, {
      onDelete: "restrict",
    }),
    deliveryId: uuid("delivery_id").references(() => adDecisions.deliveryId, {
      onDelete: "restrict",
    }),
    campaignId: uuid("campaign_id").references(() => campaigns.id, { onDelete: "restrict" }),
    validationStatus: varchar("validation_status", { length: 32 }).notNull(),
    attributionStatus: varchar("attribution_status", { length: 32 }).notNull(),
    rejectionReason: varchar("rejection_reason", { length: 120 }),
    isTest: boolean("is_test").notNull().default(true),
    eventTimestamp: timestamp("event_timestamp", { withTimezone: true }).notNull(),
    ingestedAt: timestamp("ingested_at", { withTimezone: true }).notNull().defaultNow(),
    reconciledAt: timestamp("reconciled_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("conversion_events_dedup_uq").on(
      table.advertiserOrgId,
      table.pixelId,
      table.eventId,
    ),
    index("conversion_events_campaign_idx").on(table.campaignId, table.eventTimestamp),
    index("conversion_events_delivery_idx").on(table.deliveryId),
    index("conversion_events_adv_idx").on(table.advertiserOrgId, table.ingestedAt),
  ],
);

export const conversionReconciliationLogs = pgTable(
  "conversion_reconciliation_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    conversionEventId: uuid("conversion_event_id")
      .notNull()
      .references(() => conversionEvents.id, { onDelete: "restrict" }),
    advertiserOrgId: uuid("advertiser_org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "restrict" }),
    action: varchar("action", { length: 48 }).notNull(),
    previousState: jsonb("previous_state").$type<Record<string, unknown> | null>(),
    newState: jsonb("new_state").$type<Record<string, unknown>>().notNull(),
    reasonCode: varchar("reason_code", { length: 64 }).notNull(),
    source: varchar("source", { length: 16 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("conversion_reconciliation_event_idx").on(table.conversionEventId, table.createdAt),
  ],
);
