-- AARISE ONE Ads — Phase 4 Ad Delivery Engine Migration
-- Preserves all Phase 1, 2, and 3 structures; additive only.

CREATE TABLE IF NOT EXISTS "ad_decisions" (
  "delivery_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "request_nonce" varchar(128) NOT NULL,
  "publisher_org_id" uuid NOT NULL REFERENCES "organizations"("id") ON DELETE CASCADE,
  "property_id" uuid NOT NULL REFERENCES "publisher_properties"("id") ON DELETE CASCADE,
  "ad_unit_id" uuid NOT NULL REFERENCES "ad_units"("id") ON DELETE CASCADE,
  "campaign_id" uuid REFERENCES "campaigns"("id") ON DELETE SET NULL,
  "creative_id" uuid REFERENCES "creatives"("id") ON DELETE SET NULL,
  "creative_version" integer,
  "decision" varchar(24) NOT NULL,
  "reason_code" varchar(64) NOT NULL,
  "is_test" boolean DEFAULT false NOT NULL,
  "is_house_ad" boolean DEFAULT false NOT NULL,
  "country_code" varchar(2) NOT NULL,
  "device_class" varchar(16) NOT NULL,
  "latency_ms" integer DEFAULT 0 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "ad_decisions_unit_nonce_uq" ON "ad_decisions" ("ad_unit_id", "request_nonce");
CREATE INDEX IF NOT EXISTS "ad_decisions_campaign_idx" ON "ad_decisions" ("campaign_id", "created_at");
CREATE INDEX IF NOT EXISTS "ad_decisions_pub_idx" ON "ad_decisions" ("publisher_org_id", "created_at");

CREATE TABLE IF NOT EXISTS "delivery_pacing_counters" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "campaign_id" uuid NOT NULL REFERENCES "campaigns"("id") ON DELETE CASCADE,
  "bucket_date" varchar(10) NOT NULL,
  "deliveries_count" integer DEFAULT 0 NOT NULL,
  "estimated_reserved_minor" integer DEFAULT 0 NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "pacing_campaign_date_uq" ON "delivery_pacing_counters" ("campaign_id", "bucket_date");

CREATE TABLE IF NOT EXISTS "frequency_cap_counters" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "campaign_id" uuid NOT NULL REFERENCES "campaigns"("id") ON DELETE CASCADE,
  "frequency_key_hash" varchar(128) NOT NULL,
  "bucket_date" varchar(10) NOT NULL,
  "impression_count" integer DEFAULT 0 NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "freq_cap_campaign_key_date_uq" ON "frequency_cap_counters" ("campaign_id", "frequency_key_hash", "bucket_date");

CREATE TABLE IF NOT EXISTS "house_ads" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL REFERENCES "organizations"("id") ON DELETE CASCADE,
  "name" varchar(120) NOT NULL,
  "format" varchar(32) NOT NULL,
  "headline" varchar(90) NOT NULL,
  "body" varchar(240) NOT NULL,
  "cta_text" varchar(32) NOT NULL,
  "destination_url" varchar(1000) NOT NULL,
  "country_codes" jsonb NOT NULL,
  "placement_types" jsonb NOT NULL,
  "approval_status" varchar(32) DEFAULT 'draft' NOT NULL,
  "is_active" boolean DEFAULT false NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "house_ads_active_idx" ON "house_ads" ("approval_status", "is_active");
