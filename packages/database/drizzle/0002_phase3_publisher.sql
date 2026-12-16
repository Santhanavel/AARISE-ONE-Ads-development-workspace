-- AARISE ONE Ads — Phase 3 Publisher Platform Migration
-- Preserves all Phase 1 and Phase 2 structures; additive only.

CREATE TABLE IF NOT EXISTS "publisher_profiles" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL REFERENCES "organizations"("id") ON DELETE CASCADE,
  "entity_type" varchar(32) NOT NULL,
  "legal_name" varchar(180) NOT NULL,
  "display_name" varchar(120) NOT NULL,
  "country_code" varchar(2) NOT NULL,
  "currency" varchar(3) NOT NULL,
  "website_url" varchar(500),
  "publisher_category" varchar(64) NOT NULL,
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
CREATE UNIQUE INDEX IF NOT EXISTS "publisher_profiles_org_uq" ON "publisher_profiles" ("organization_id");

CREATE TABLE IF NOT EXISTS "publisher_properties" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL REFERENCES "organizations"("id") ON DELETE CASCADE,
  "property_type" varchar(32) NOT NULL,
  "display_name" varchar(120) NOT NULL,
  "domain_or_package" varchar(255) NOT NULL,
  "store_url" varchar(500),
  "category" varchar(64) NOT NULL,
  "audience_context" varchar(32) DEFAULT 'general' NOT NULL,
  "country_codes" jsonb NOT NULL,
  "languages" jsonb NOT NULL,
  "ownership_verification_status" varchar(32) DEFAULT 'unverified' NOT NULL,
  "approval_status" varchar(32) DEFAULT 'draft' NOT NULL,
  "is_active" boolean DEFAULT false NOT NULL,
  "config_version" integer DEFAULT 1 NOT NULL,
  "reviewed_by" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "reviewed_at" timestamp with time zone,
  "rejection_reason" text,
  "created_by" uuid NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "pub_properties_org_type_domain_uq" ON "publisher_properties" ("organization_id", "property_type", "domain_or_package");
CREATE INDEX IF NOT EXISTS "pub_properties_org_idx" ON "publisher_properties" ("organization_id");
CREATE INDEX IF NOT EXISTS "pub_properties_approval_idx" ON "publisher_properties" ("approval_status");

CREATE TABLE IF NOT EXISTS "property_verification_challenges" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "property_id" uuid NOT NULL REFERENCES "publisher_properties"("id") ON DELETE CASCADE,
  "organization_id" uuid NOT NULL REFERENCES "organizations"("id") ON DELETE CASCADE,
  "method" varchar(32) NOT NULL,
  "token" varchar(128) NOT NULL,
  "token_hash" varchar(128) NOT NULL,
  "expected_location" varchar(500) NOT NULL,
  "status" varchar(32) DEFAULT 'pending' NOT NULL,
  "attempt_count" integer DEFAULT 0 NOT NULL,
  "last_attempt_at" timestamp with time zone,
  "verified_at" timestamp with time zone,
  "failure_reason" text,
  "expires_at" timestamp with time zone NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "prop_verif_token_hash_uq" ON "property_verification_challenges" ("token_hash");
CREATE INDEX IF NOT EXISTS "prop_verif_property_idx" ON "property_verification_challenges" ("property_id", "created_at");

CREATE TABLE IF NOT EXISTS "ad_units" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "property_id" uuid NOT NULL REFERENCES "publisher_properties"("id") ON DELETE CASCADE,
  "organization_id" uuid NOT NULL REFERENCES "organizations"("id") ON DELETE CASCADE,
  "name" varchar(120) NOT NULL,
  "placement_type" varchar(32) NOT NULL,
  "supported_formats" jsonb NOT NULL,
  "width" integer DEFAULT 0 NOT NULL,
  "height" integer DEFAULT 0 NOT NULL,
  "is_responsive" boolean DEFAULT true NOT NULL,
  "device_targets" jsonb NOT NULL,
  "label" varchar(32) DEFAULT 'Sponsored' NOT NULL,
  "description" varchar(300),
  "test_mode_enabled" boolean DEFAULT true NOT NULL,
  "approval_status" varchar(32) DEFAULT 'draft' NOT NULL,
  "is_active" boolean DEFAULT false NOT NULL,
  "config_version" integer DEFAULT 1 NOT NULL,
  "reviewed_by" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "reviewed_at" timestamp with time zone,
  "rejection_reason" text,
  "created_by" uuid NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "ad_units_org_idx" ON "ad_units" ("organization_id");
CREATE INDEX IF NOT EXISTS "ad_units_property_idx" ON "ad_units" ("property_id");

CREATE TABLE IF NOT EXISTS "property_restrictions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "property_id" uuid NOT NULL REFERENCES "publisher_properties"("id") ON DELETE CASCADE,
  "organization_id" uuid NOT NULL REFERENCES "organizations"("id") ON DELETE CASCADE,
  "blocked_categories" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "blocked_advertiser_org_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "allowed_formats" jsonb NOT NULL,
  "sensitive_categories_blocked" boolean DEFAULT true NOT NULL,
  "updated_by" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "prop_restrictions_prop_uq" ON "property_restrictions" ("property_id");

CREATE TABLE IF NOT EXISTS "ad_unit_restrictions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "ad_unit_id" uuid NOT NULL REFERENCES "ad_units"("id") ON DELETE CASCADE,
  "organization_id" uuid NOT NULL REFERENCES "organizations"("id") ON DELETE CASCADE,
  "blocked_categories" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "blocked_advertiser_org_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "allowed_formats" jsonb NOT NULL,
  "updated_by" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "ad_unit_restrictions_unit_uq" ON "ad_unit_restrictions" ("ad_unit_id");
