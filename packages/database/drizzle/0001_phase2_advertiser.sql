-- AARISE ONE Ads — Phase 2 Advertiser Platform Migration
-- Preserves all Phase 1 tables; additive only.

CREATE TABLE IF NOT EXISTS "advertiser_profiles" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL REFERENCES "organizations"("id") ON DELETE CASCADE,
  "entity_type" varchar(32) NOT NULL,
  "legal_name" varchar(180) NOT NULL,
  "display_name" varchar(120) NOT NULL,
  "country_code" varchar(2) NOT NULL,
  "currency" varchar(3) NOT NULL,
  "website_url" varchar(500) NOT NULL,
  "business_category" varchar(100) NOT NULL,
  "contact_name" varchar(120) NOT NULL,
  "contact_email" varchar(255) NOT NULL,
  "contact_phone" varchar(32) NOT NULL,
  "tax_id" varchar(64),
  "address_line1" varchar(200) NOT NULL,
  "city" varchar(100) NOT NULL,
  "state" varchar(100) NOT NULL,
  "postal_code" varchar(20) NOT NULL,
  "verification_status" varchar(32) DEFAULT 'draft' NOT NULL,
  "reviewed_by" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "reviewed_at" timestamp with time zone,
  "rejection_reason" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "advertiser_profiles_org_uq" ON "advertiser_profiles" ("organization_id");

CREATE TABLE IF NOT EXISTS "advertiser_verification_documents" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "advertiser_profile_id" uuid NOT NULL REFERENCES "advertiser_profiles"("id") ON DELETE CASCADE,
  "organization_id" uuid NOT NULL REFERENCES "organizations"("id") ON DELETE CASCADE,
  "document_type" varchar(64) NOT NULL,
  "file_name" varchar(255) NOT NULL,
  "mime_type" varchar(100) NOT NULL,
  "file_size_bytes" integer NOT NULL,
  "storage_key" varchar(500) NOT NULL,
  "checksum_sha256" varchar(64) NOT NULL,
  "scan_status" varchar(32) DEFAULT 'scanned_clean' NOT NULL,
  "uploaded_by" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "adv_docs_org_idx" ON "advertiser_verification_documents" ("organization_id");

CREATE TABLE IF NOT EXISTS "campaigns" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL REFERENCES "organizations"("id") ON DELETE CASCADE,
  "name" varchar(140) NOT NULL,
  "objective" varchar(32) NOT NULL,
  "pricing_model" varchar(32) NOT NULL,
  "currency" varchar(3) NOT NULL,
  "unit_price_minor" integer NOT NULL,
  "total_budget_minor" integer NOT NULL,
  "daily_budget_minor" integer,
  "fixed_placement_ref" varchar(120),
  "start_at" timestamp with time zone NOT NULL,
  "end_at" timestamp with time zone NOT NULL,
  "timezone" varchar(64) NOT NULL,
  "targeting" jsonb NOT NULL,
  "approval_status" varchar(32) DEFAULT 'draft' NOT NULL,
  "funding_status" varchar(32) DEFAULT 'unfunded' NOT NULL,
  "activation_status" varchar(32) DEFAULT 'inactive' NOT NULL,
  "emergency_pause_status" varchar(32) DEFAULT 'none' NOT NULL,
  "current_version" integer DEFAULT 1 NOT NULL,
  "created_by" uuid NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "campaigns_org_created_idx" ON "campaigns" ("organization_id", "created_at");
CREATE INDEX IF NOT EXISTS "campaigns_approval_idx" ON "campaigns" ("approval_status");

CREATE TABLE IF NOT EXISTS "campaign_versions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "campaign_id" uuid NOT NULL REFERENCES "campaigns"("id") ON DELETE CASCADE,
  "organization_id" uuid NOT NULL REFERENCES "organizations"("id") ON DELETE CASCADE,
  "version_number" integer NOT NULL,
  "snapshot" jsonb NOT NULL,
  "approval_status" varchar(32) NOT NULL,
  "created_by" uuid NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "campaign_versions_uq" ON "campaign_versions" ("campaign_id", "version_number");

CREATE TABLE IF NOT EXISTS "campaign_budget_history" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "campaign_id" uuid NOT NULL REFERENCES "campaigns"("id") ON DELETE CASCADE,
  "organization_id" uuid NOT NULL REFERENCES "organizations"("id") ON DELETE CASCADE,
  "previous_total_minor" integer,
  "new_total_minor" integer NOT NULL,
  "previous_daily_minor" integer,
  "new_daily_minor" integer,
  "currency" varchar(3) NOT NULL,
  "changed_by" uuid NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
  "reason" varchar(240) NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "campaign_budget_hist_idx" ON "campaign_budget_history" ("campaign_id", "created_at");

CREATE TABLE IF NOT EXISTS "creative_assets" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL REFERENCES "organizations"("id") ON DELETE CASCADE,
  "file_name" varchar(255) NOT NULL,
  "mime_type" varchar(100) NOT NULL,
  "file_size_bytes" integer NOT NULL,
  "width" integer NOT NULL,
  "height" integer NOT NULL,
  "storage_key" varchar(500) NOT NULL,
  "checksum_sha256" varchar(64) NOT NULL,
  "scan_status" varchar(32) DEFAULT 'scanned_clean' NOT NULL,
  "uploaded_by" uuid NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "creative_assets_org_idx" ON "creative_assets" ("organization_id");

CREATE TABLE IF NOT EXISTS "creatives" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL REFERENCES "organizations"("id") ON DELETE CASCADE,
  "campaign_id" uuid NOT NULL REFERENCES "campaigns"("id") ON DELETE CASCADE,
  "name" varchar(120) NOT NULL,
  "format" varchar(32) NOT NULL,
  "approval_status" varchar(32) DEFAULT 'draft' NOT NULL,
  "current_version" integer DEFAULT 1 NOT NULL,
  "created_by" uuid NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "creatives_org_idx" ON "creatives" ("organization_id");
CREATE INDEX IF NOT EXISTS "creatives_campaign_idx" ON "creatives" ("campaign_id");

CREATE TABLE IF NOT EXISTS "creative_versions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "creative_id" uuid NOT NULL REFERENCES "creatives"("id") ON DELETE CASCADE,
  "organization_id" uuid NOT NULL REFERENCES "organizations"("id") ON DELETE CASCADE,
  "version_number" integer NOT NULL,
  "headline" varchar(90) NOT NULL,
  "body" varchar(240) NOT NULL,
  "cta_text" varchar(32) NOT NULL,
  "destination_url" varchar(1000) NOT NULL,
  "asset_id" uuid REFERENCES "creative_assets"("id") ON DELETE SET NULL,
  "checksum_sha256" varchar(64) NOT NULL,
  "approval_status" varchar(32) DEFAULT 'draft' NOT NULL,
  "rejection_reason" text,
  "reviewed_by" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "reviewed_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "creative_versions_uq" ON "creative_versions" ("creative_id", "version_number");

CREATE TABLE IF NOT EXISTS "moderation_reviews" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "entity_type" varchar(32) NOT NULL,
  "entity_id" uuid NOT NULL,
  "organization_id" uuid NOT NULL REFERENCES "organizations"("id") ON DELETE CASCADE,
  "version_number" integer,
  "decision" varchar(32) NOT NULL,
  "reason_code" varchar(64) NOT NULL,
  "notes" text NOT NULL,
  "reviewer_user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "moderation_reviews_entity_idx" ON "moderation_reviews" ("entity_type", "entity_id", "created_at");
CREATE INDEX IF NOT EXISTS "moderation_reviews_org_idx" ON "moderation_reviews" ("organization_id", "created_at");
