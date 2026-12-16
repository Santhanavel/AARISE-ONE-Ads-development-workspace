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
import { campaigns, creatives } from "./advertiser";
import { organizations } from "./core";
import { adUnits, publisherProperties } from "./publisher";

// =============================================================================
// 1. Ad Decisions & Duplicate Nonce Protection
// =============================================================================

export const adDecisions = pgTable(
  "ad_decisions",
  {
    deliveryId: uuid("delivery_id").defaultRandom().primaryKey(),
    requestNonce: varchar("request_nonce", { length: 128 }).notNull(),
    publisherOrgId: uuid("publisher_org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    propertyId: uuid("property_id")
      .notNull()
      .references(() => publisherProperties.id, { onDelete: "cascade" }),
    adUnitId: uuid("ad_unit_id")
      .notNull()
      .references(() => adUnits.id, { onDelete: "cascade" }),
    campaignId: uuid("campaign_id").references(() => campaigns.id, { onDelete: "set null" }),
    creativeId: uuid("creative_id").references(() => creatives.id, { onDelete: "set null" }),
    creativeVersion: integer("creative_version"),
    decision: varchar("decision", { length: 24 }).notNull(), // filled | house_ad | no_fill
    reasonCode: varchar("reason_code", { length: 64 }).notNull(),
    isTest: boolean("is_test").notNull().default(false),
    isHouseAd: boolean("is_house_ad").notNull().default(false),
    countryCode: varchar("country_code", { length: 2 }).notNull(),
    deviceClass: varchar("device_class", { length: 16 }).notNull(),
    latencyMs: integer("latency_ms").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("ad_decisions_unit_nonce_uq").on(table.adUnitId, table.requestNonce),
    index("ad_decisions_campaign_idx").on(table.campaignId, table.createdAt),
    index("ad_decisions_pub_idx").on(table.publisherOrgId, table.createdAt),
  ],
);

// =============================================================================
// 2. Concurrency-Safe Pacing & Frequency Cap Counters
// =============================================================================

export const deliveryPacingCounters = pgTable(
  "delivery_pacing_counters",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "cascade" }),
    bucketDate: varchar("bucket_date", { length: 10 }).notNull(), // YYYY-MM-DD UTC
    deliveriesCount: integer("deliveries_count").notNull().default(0),
    estimatedReservedMinor: integer("estimated_reserved_minor").notNull().default(0),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("pacing_campaign_date_uq").on(table.campaignId, table.bucketDate),
  ],
);

export const frequencyCapCounters = pgTable(
  "frequency_cap_counters",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "cascade" }),
    frequencyKeyHash: varchar("frequency_key_hash", { length: 128 }).notNull(),
    bucketDate: varchar("bucket_date", { length: 10 }).notNull(),
    impressionCount: integer("impression_count").notNull().default(0),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("freq_cap_campaign_key_date_uq").on(
      table.campaignId,
      table.frequencyKeyHash,
      table.bucketDate,
    ),
  ],
);

// =============================================================================
// 3. Explicitly Configured House Ads (Fallback)
// =============================================================================

export const houseAds = pgTable(
  "house_ads",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 120 }).notNull(),
    format: varchar("format", { length: 32 }).notNull(),
    headline: varchar("headline", { length: 90 }).notNull(),
    body: varchar("body", { length: 240 }).notNull(),
    ctaText: varchar("cta_text", { length: 32 }).notNull(),
    destinationUrl: varchar("destination_url", { length: 1000 }).notNull(),
    countryCodes: jsonb("country_codes").$type<string[]>().notNull(),
    placementTypes: jsonb("placement_types").$type<string[]>().notNull(),
    approvalStatus: varchar("approval_status", { length: 32 }).notNull().default("draft"),
    isActive: boolean("is_active").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("house_ads_active_idx").on(table.approvalStatus, table.isActive)],
);
