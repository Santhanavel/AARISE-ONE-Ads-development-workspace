-- =============================================================================
-- Stage 6 Proposed Additive Migration: 0008_conversion_tracking.sql
-- STATUS: PREPARED FOR REVIEW — DO NOT APPLY WITHOUT EXPLICIT APPROVAL
-- =============================================================================

CREATE TABLE IF NOT EXISTS "click_references" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "ref_hash" varchar(64) NOT NULL UNIQUE,
  "delivery_id" uuid NOT NULL REFERENCES "ad_decisions"("delivery_id") ON DELETE RESTRICT,
  "campaign_id" uuid NOT NULL REFERENCES "campaigns"("id") ON DELETE RESTRICT,
  "creative_id" uuid NOT NULL REFERENCES "creatives"("id") ON DELETE RESTRICT,
  "ad_unit_id" uuid NOT NULL REFERENCES "ad_units"("id") ON DELETE RESTRICT,
  "advertiser_org_id" uuid NOT NULL REFERENCES "organizations"("id") ON DELETE RESTRICT,
  "placement_context" varchar(64) NOT NULL DEFAULT 'general',
  "is_test" boolean NOT NULL DEFAULT true,
  "clicked_at" timestamp with time zone NOT NULL DEFAULT now(),
  "expires_at" timestamp with time zone NOT NULL,
  "revoked_at" timestamp with time zone
);

CREATE INDEX IF NOT EXISTS "click_references_delivery_idx" ON "click_references" ("delivery_id");
CREATE INDEX IF NOT EXISTS "click_references_adv_idx" ON "click_references" ("advertiser_org_id", "clicked_at" DESC);
CREATE INDEX IF NOT EXISTS "click_references_expires_idx" ON "click_references" ("expires_at");

CREATE TABLE IF NOT EXISTS "conversion_pixels" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "advertiser_org_id" uuid NOT NULL REFERENCES "organizations"("id") ON DELETE RESTRICT,
  "name" varchar(120) NOT NULL,
  "allowed_origins" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "tracking_purpose" varchar(64) NOT NULL DEFAULT 'conversion_measurement',
  "click_attribution_days" integer NOT NULL DEFAULT 7 CHECK ("click_attribution_days" >= 1 AND "click_attribution_days" <= 30),
  "allowed_capi_bases" jsonb NOT NULL DEFAULT '["opt_in"]'::jsonb,
  "status" varchar(24) NOT NULL DEFAULT 'active' CHECK ("status" IN ('active', 'disabled', 'revoked')),
  "last_activity_at" timestamp with time zone,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "conversion_pixels_org_idx" ON "conversion_pixels" ("advertiser_org_id", "status");

CREATE TABLE IF NOT EXISTS "conversion_api_keys" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "advertiser_org_id" uuid NOT NULL REFERENCES "organizations"("id") ON DELETE RESTRICT,
  "pixel_id" uuid NOT NULL REFERENCES "conversion_pixels"("id") ON DELETE RESTRICT,
  "key_prefix" varchar(20) NOT NULL,
  "key_hash" varchar(64) NOT NULL UNIQUE,
  "status" varchar(24) NOT NULL DEFAULT 'active' CHECK ("status" IN ('active', 'revoked', 'expired')),
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "expires_at" timestamp with time zone,
  "revoked_at" timestamp with time zone,
  "last_used_at" timestamp with time zone
);

CREATE INDEX IF NOT EXISTS "conversion_api_keys_pixel_idx" ON "conversion_api_keys" ("pixel_id", "status");
CREATE INDEX IF NOT EXISTS "conversion_api_keys_adv_idx" ON "conversion_api_keys" ("advertiser_org_id", "status");

CREATE TABLE IF NOT EXISTS "consent_revocations" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "advertiser_org_id" uuid NOT NULL REFERENCES "organizations"("id") ON DELETE RESTRICT,
  "pixel_id" uuid NOT NULL REFERENCES "conversion_pixels"("id") ON DELETE RESTRICT,
  "subject_hash" varchar(64) NOT NULL,
  "reason" varchar(120) NOT NULL DEFAULT 'user_withdrawn',
  "revoked_at" timestamp with time zone NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS "consent_revocations_uq" ON "consent_revocations" ("advertiser_org_id", "pixel_id", "subject_hash");

CREATE TABLE IF NOT EXISTS "conversion_events" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "advertiser_org_id" uuid NOT NULL REFERENCES "organizations"("id") ON DELETE RESTRICT,
  "pixel_id" uuid NOT NULL REFERENCES "conversion_pixels"("id") ON DELETE RESTRICT,
  "event_id" varchar(128) NOT NULL,
  "event_name" varchar(64) NOT NULL,
  "initial_source" varchar(16) NOT NULL CHECK ("initial_source" IN ('pixel', 'capi')),
  "reconciled_sources" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "verified_by_capi" boolean NOT NULL DEFAULT false,
  "value_minor" bigint NOT NULL DEFAULT 0 CHECK ("value_minor" >= 0),
  "currency" varchar(3) NOT NULL DEFAULT 'INR',
  "consent_status" varchar(32) NOT NULL,
  "consent_basis" varchar(32) NOT NULL,
  "consent_version" varchar(32) NOT NULL,
  "click_reference_id" uuid REFERENCES "click_references"("id") ON DELETE RESTRICT,
  "delivery_id" uuid REFERENCES "ad_decisions"("delivery_id") ON DELETE RESTRICT,
  "campaign_id" uuid REFERENCES "campaigns"("id") ON DELETE RESTRICT,
  "validation_status" varchar(32) NOT NULL CHECK ("validation_status" IN ('received', 'validated', 'attributed', 'unattributed', 'duplicate', 'rejected', 'reconciliation_pending')),
  "attribution_status" varchar(32) NOT NULL CHECK ("attribution_status" IN ('attributed', 'unattributed', 'rejected')),
  "rejection_reason" varchar(120),
  "is_test" boolean NOT NULL DEFAULT true,
  "event_timestamp" timestamp with time zone NOT NULL,
  "ingested_at" timestamp with time zone NOT NULL DEFAULT now(),
  "reconciled_at" timestamp with time zone
);

CREATE UNIQUE INDEX IF NOT EXISTS "conversion_events_dedup_uq" ON "conversion_events" ("advertiser_org_id", "pixel_id", "event_id");
CREATE INDEX IF NOT EXISTS "conversion_events_campaign_idx" ON "conversion_events" ("campaign_id", "event_timestamp" DESC);
CREATE INDEX IF NOT EXISTS "conversion_events_delivery_idx" ON "conversion_events" ("delivery_id");
CREATE INDEX IF NOT EXISTS "conversion_events_adv_idx" ON "conversion_events" ("advertiser_org_id", "ingested_at" DESC);

CREATE TABLE IF NOT EXISTS "conversion_reconciliation_logs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "conversion_event_id" uuid NOT NULL REFERENCES "conversion_events"("id") ON DELETE RESTRICT,
  "advertiser_org_id" uuid NOT NULL REFERENCES "organizations"("id") ON DELETE RESTRICT,
  "action" varchar(48) NOT NULL,
  "previous_state" jsonb,
  "new_state" jsonb NOT NULL,
  "reason_code" varchar(64) NOT NULL,
  "source" varchar(16) NOT NULL CHECK ("source" IN ('pixel', 'capi')),
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "conversion_reconciliation_event_idx" ON "conversion_reconciliation_logs" ("conversion_event_id", "created_at" DESC);
