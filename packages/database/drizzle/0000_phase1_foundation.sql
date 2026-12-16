-- AARISE ONE Ads — Phase 1 Core Foundation Migration
-- Standard PostgreSQL DDL (compatible with PostgreSQL 15+ and PGlite)

CREATE TABLE IF NOT EXISTS "users" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "email" varchar(255) NOT NULL,
  "full_name" varchar(120) NOT NULL,
  "password_hash" text NOT NULL,
  "email_verified_at" timestamp with time zone,
  "mfa_enabled" boolean DEFAULT false NOT NULL,
  "mfa_secret_encrypted" text,
  "status" varchar(32) DEFAULT 'active' NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "users_email_uq" ON "users" ("email");

CREATE TABLE IF NOT EXISTS "sessions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "token_hash" varchar(128) NOT NULL,
  "ip_hash" varchar(128),
  "user_agent" varchar(512),
  "mfa_verified_at" timestamp with time zone,
  "expires_at" timestamp with time zone NOT NULL,
  "revoked_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "sessions_token_hash_uq" ON "sessions" ("token_hash");
CREATE INDEX IF NOT EXISTS "sessions_user_id_idx" ON "sessions" ("user_id");

CREATE TABLE IF NOT EXISTS "organizations" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "legal_name" varchar(180) NOT NULL,
  "display_name" varchar(120) NOT NULL,
  "entity_type" varchar(32) NOT NULL,
  "country_code" varchar(2) NOT NULL,
  "status" varchar(32) DEFAULT 'active' NOT NULL,
  "capabilities" jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "organizations_country_idx" ON "organizations" ("country_code");

CREATE TABLE IF NOT EXISTS "organization_memberships" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL REFERENCES "organizations"("id") ON DELETE CASCADE,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "role_key" varchar(64) NOT NULL,
  "membership_status" varchar(32) DEFAULT 'active' NOT NULL,
  "invited_by" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "joined_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "org_memberships_org_user_uq" ON "organization_memberships" ("organization_id", "user_id");
CREATE INDEX IF NOT EXISTS "org_memberships_user_idx" ON "organization_memberships" ("user_id");

CREATE TABLE IF NOT EXISTS "organization_invitations" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL REFERENCES "organizations"("id") ON DELETE CASCADE,
  "email" varchar(255) NOT NULL,
  "role_key" varchar(64) NOT NULL,
  "token_hash" varchar(128) NOT NULL,
  "invited_by" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "expires_at" timestamp with time zone NOT NULL,
  "accepted_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "org_invitations_token_hash_uq" ON "organization_invitations" ("token_hash");
CREATE INDEX IF NOT EXISTS "org_invitations_org_email_idx" ON "organization_invitations" ("organization_id", "email");

CREATE TABLE IF NOT EXISTS "staff_role_assignments" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "role_key" varchar(64) NOT NULL,
  "granted_by" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "staff_roles_user_role_uq" ON "staff_role_assignments" ("user_id", "role_key");
CREATE INDEX IF NOT EXISTS "staff_roles_user_idx" ON "staff_role_assignments" ("user_id");

CREATE TABLE IF NOT EXISTS "audit_logs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "actor_user_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "organization_id" uuid REFERENCES "organizations"("id") ON DELETE SET NULL,
  "action" varchar(120) NOT NULL,
  "target_type" varchar(64) NOT NULL,
  "target_id" varchar(128),
  "request_id" varchar(128) NOT NULL,
  "ip_hash" varchar(128),
  "metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "audit_logs_org_created_idx" ON "audit_logs" ("organization_id", "created_at");
CREATE INDEX IF NOT EXISTS "audit_logs_actor_created_idx" ON "audit_logs" ("actor_user_id", "created_at");

CREATE TABLE IF NOT EXISTS "market_enablement" (
  "country_code" varchar(2) PRIMARY KEY NOT NULL,
  "country_name" varchar(100) NOT NULL,
  "is_enabled" boolean DEFAULT false NOT NULL,
  "advertiser_onboarding_allowed" boolean DEFAULT false NOT NULL,
  "publisher_onboarding_allowed" boolean DEFAULT false NOT NULL,
  "delivery_allowed" boolean DEFAULT false NOT NULL,
  "default_currency" varchar(3) DEFAULT 'INR' NOT NULL,
  "supported_currencies" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "live_payments_enabled" boolean DEFAULT false NOT NULL,
  "live_payouts_enabled" boolean DEFAULT false NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "revenue_share_agreements" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "scope_type" varchar(32) NOT NULL,
  "scope_id" uuid,
  "publisher_share_bps" integer NOT NULL,
  "platform_share_bps" integer NOT NULL,
  "currency" varchar(3) DEFAULT 'INR' NOT NULL,
  "effective_from" timestamp with time zone NOT NULL,
  "effective_to" timestamp with time zone,
  "is_sandbox" boolean DEFAULT true NOT NULL,
  "created_by" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "rev_share_scope_effective_idx" ON "revenue_share_agreements" ("scope_type", "scope_id", "effective_from");
