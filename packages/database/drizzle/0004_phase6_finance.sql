-- AARISE ONE Ads — Phase 6 Measurement, Billing & Immutable Financial Ledger Migration
-- Preserves all Phase 1–5 structures; additive only.

CREATE TABLE IF NOT EXISTS "measurement_events" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "event_id" uuid NOT NULL,
  "event_type" varchar(32) NOT NULL,
  "delivery_id" uuid NOT NULL,
  "publisher_org_id" uuid NOT NULL REFERENCES "organizations"("id") ON DELETE RESTRICT,
  "property_id" uuid NOT NULL REFERENCES "publisher_properties"("id") ON DELETE RESTRICT,
  "ad_unit_id" uuid NOT NULL REFERENCES "ad_units"("id") ON DELETE RESTRICT,
  "campaign_id" uuid REFERENCES "campaigns"("id") ON DELETE RESTRICT,
  "creative_id" uuid REFERENCES "creatives"("id") ON DELETE RESTRICT,
  "schema_version" varchar(16) NOT NULL,
  "sdk_version" varchar(16) NOT NULL,
  "event_time" timestamp with time zone NOT NULL,
  "received_at" timestamp with time zone DEFAULT now() NOT NULL,
  "is_test" boolean DEFAULT false NOT NULL,
  "dedupe_key" varchar(128) NOT NULL,
  "processing_state" varchar(32) DEFAULT 'received' NOT NULL,
  "ivt_status" varchar(24) DEFAULT 'clean' NOT NULL,
  "ivt_score" integer DEFAULT 0 NOT NULL,
  "ivt_reasons" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "context" jsonb DEFAULT '{}'::jsonb NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "measurement_events_event_id_uq" ON "measurement_events" ("event_id");
CREATE UNIQUE INDEX IF NOT EXISTS "measurement_events_dedupe_uq" ON "measurement_events" ("dedupe_key");
CREATE INDEX IF NOT EXISTS "measurement_events_delivery_idx" ON "measurement_events" ("delivery_id");
CREATE INDEX IF NOT EXISTS "measurement_events_campaign_idx" ON "measurement_events" ("campaign_id", "received_at");

CREATE TABLE IF NOT EXISTS "invalid_traffic_cases" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "event_id" uuid NOT NULL REFERENCES "measurement_events"("id") ON DELETE CASCADE,
  "publisher_org_id" uuid NOT NULL REFERENCES "organizations"("id") ON DELETE RESTRICT,
  "property_id" uuid NOT NULL REFERENCES "publisher_properties"("id") ON DELETE RESTRICT,
  "ad_unit_id" uuid NOT NULL REFERENCES "ad_units"("id") ON DELETE RESTRICT,
  "campaign_id" uuid REFERENCES "campaigns"("id") ON DELETE SET NULL,
  "rule_code" varchar(64) NOT NULL,
  "severity" varchar(16) NOT NULL,
  "risk_score" integer NOT NULL,
  "review_status" varchar(24) DEFAULT 'open' NOT NULL,
  "evidence" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "ivt_cases_pub_idx" ON "invalid_traffic_cases" ("publisher_org_id", "created_at");

CREATE TABLE IF NOT EXISTS "billing_qualification_records" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "event_id" uuid REFERENCES "measurement_events"("id") ON DELETE RESTRICT,
  "campaign_id" uuid NOT NULL REFERENCES "campaigns"("id") ON DELETE RESTRICT,
  "publisher_org_id" uuid NOT NULL REFERENCES "organizations"("id") ON DELETE RESTRICT,
  "pricing_model" varchar(32) NOT NULL,
  "billable_quantity" integer NOT NULL,
  "gross_amount_minor" integer NOT NULL,
  "currency" varchar(3) NOT NULL,
  "idempotency_key" varchar(160) NOT NULL,
  "status" varchar(24) DEFAULT 'qualified' NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "billing_qual_idemp_uq" ON "billing_qualification_records" ("idempotency_key");
CREATE INDEX IF NOT EXISTS "billing_qual_campaign_idx" ON "billing_qualification_records" ("campaign_id", "created_at");

CREATE TABLE IF NOT EXISTS "ledger_accounts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid REFERENCES "organizations"("id") ON DELETE RESTRICT,
  "account_type" varchar(40) NOT NULL,
  "currency" varchar(3) NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "ledger_accounts_org_type_curr_uq" ON "ledger_accounts" ("organization_id", "account_type", "currency");

CREATE TABLE IF NOT EXISTS "ledger_transactions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "transaction_type" varchar(40) NOT NULL,
  "reference_type" varchar(40) NOT NULL,
  "reference_id" varchar(128) NOT NULL,
  "idempotency_key" varchar(160) NOT NULL,
  "currency" varchar(3) NOT NULL,
  "is_sandbox" boolean DEFAULT true NOT NULL,
  "actor_user_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "effective_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "ledger_tx_idemp_uq" ON "ledger_transactions" ("idempotency_key");
CREATE INDEX IF NOT EXISTS "ledger_tx_ref_idx" ON "ledger_transactions" ("reference_type", "reference_id");

CREATE TABLE IF NOT EXISTS "ledger_entries" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "transaction_id" uuid NOT NULL REFERENCES "ledger_transactions"("id") ON DELETE RESTRICT,
  "ledger_account_id" uuid NOT NULL REFERENCES "ledger_accounts"("id") ON DELETE RESTRICT,
  "organization_id" uuid REFERENCES "organizations"("id") ON DELETE RESTRICT,
  "direction" varchar(8) NOT NULL,
  "amount_minor" integer NOT NULL CHECK ("amount_minor" > 0),
  "currency" varchar(3) NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "ledger_entries_tx_idx" ON "ledger_entries" ("transaction_id");
CREATE INDEX IF NOT EXISTS "ledger_entries_acct_idx" ON "ledger_entries" ("ledger_account_id", "created_at");

CREATE TABLE IF NOT EXISTS "advertiser_wallets" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL REFERENCES "organizations"("id") ON DELETE RESTRICT,
  "currency" varchar(3) NOT NULL,
  "available_minor" integer DEFAULT 0 NOT NULL CHECK ("available_minor" >= 0),
  "reserved_minor" integer DEFAULT 0 NOT NULL CHECK ("reserved_minor" >= 0),
  "spent_minor" integer DEFAULT 0 NOT NULL,
  "is_sandbox" boolean DEFAULT true NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "adv_wallets_org_curr_uq" ON "advertiser_wallets" ("organization_id", "currency");

CREATE TABLE IF NOT EXISTS "campaign_budget_reservations" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "campaign_id" uuid NOT NULL REFERENCES "campaigns"("id") ON DELETE RESTRICT,
  "organization_id" uuid NOT NULL REFERENCES "organizations"("id") ON DELETE RESTRICT,
  "currency" varchar(3) NOT NULL,
  "reserved_minor" integer DEFAULT 0 NOT NULL,
  "consumed_minor" integer DEFAULT 0 NOT NULL,
  "released_minor" integer DEFAULT 0 NOT NULL,
  "state" varchar(24) DEFAULT 'active' NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CHECK ("consumed_minor" + "released_minor" <= "reserved_minor")
);
CREATE UNIQUE INDEX IF NOT EXISTS "camp_budget_res_camp_uq" ON "campaign_budget_reservations" ("campaign_id");

CREATE TABLE IF NOT EXISTS "cpm_accumulation_buckets" (
  "campaign_id" uuid PRIMARY KEY REFERENCES "campaigns"("id") ON DELETE RESTRICT,
  "accumulated_impressions" integer DEFAULT 0 NOT NULL,
  "billed_impressions" integer DEFAULT 0 NOT NULL,
  "billed_minor_total" integer DEFAULT 0 NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "publisher_earnings" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "billing_qualification_id" uuid NOT NULL REFERENCES "billing_qualification_records"("id") ON DELETE RESTRICT,
  "publisher_org_id" uuid NOT NULL REFERENCES "organizations"("id") ON DELETE RESTRICT,
  "campaign_id" uuid NOT NULL REFERENCES "campaigns"("id") ON DELETE RESTRICT,
  "revenue_share_agreement_id" uuid NOT NULL REFERENCES "revenue_share_agreements"("id") ON DELETE RESTRICT,
  "currency" varchar(3) NOT NULL,
  "gross_amount_minor" integer NOT NULL,
  "publisher_share_minor" integer NOT NULL,
  "platform_share_minor" integer NOT NULL,
  "status" varchar(24) DEFAULT 'pending' NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "pub_earnings_qual_uq" ON "publisher_earnings" ("billing_qualification_id");
CREATE INDEX IF NOT EXISTS "pub_earnings_org_idx" ON "publisher_earnings" ("publisher_org_id", "created_at");

CREATE TABLE IF NOT EXISTS "refund_records" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL REFERENCES "organizations"("id") ON DELETE RESTRICT,
  "original_transaction_id" uuid NOT NULL REFERENCES "ledger_transactions"("id") ON DELETE RESTRICT,
  "reversal_transaction_id" uuid NOT NULL REFERENCES "ledger_transactions"("id") ON DELETE RESTRICT,
  "amount_minor" integer NOT NULL,
  "currency" varchar(3) NOT NULL,
  "reason_code" varchar(64) NOT NULL,
  "dispute_ref" varchar(128),
  "idempotency_key" varchar(160) NOT NULL,
  "created_by" uuid NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "refund_records_idemp_uq" ON "refund_records" ("idempotency_key");
CREATE INDEX IF NOT EXISTS "refund_records_orig_tx_idx" ON "refund_records" ("original_transaction_id");

CREATE TABLE IF NOT EXISTS "sandbox_payment_intents" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL REFERENCES "organizations"("id") ON DELETE RESTRICT,
  "provider" varchar(40) DEFAULT 'sandbox_razorpay' NOT NULL,
  "provider_ref" varchar(128) NOT NULL,
  "amount_minor" integer NOT NULL,
  "currency" varchar(3) NOT NULL,
  "status" varchar(24) DEFAULT 'settled' NOT NULL,
  "idempotency_key" varchar(160) NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "sandbox_pi_idemp_uq" ON "sandbox_payment_intents" ("idempotency_key");
CREATE UNIQUE INDEX IF NOT EXISTS "sandbox_pi_ref_uq" ON "sandbox_payment_intents" ("provider_ref");

CREATE TABLE IF NOT EXISTS "payout_requests" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "publisher_org_id" uuid NOT NULL REFERENCES "organizations"("id") ON DELETE RESTRICT,
  "amount_minor" integer NOT NULL,
  "currency" varchar(3) NOT NULL,
  "status" varchar(24) DEFAULT 'requested' NOT NULL,
  "provider_ref" varchar(128),
  "idempotency_key" varchar(160) NOT NULL,
  "requested_by" uuid NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
  "approved_by" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "payout_req_idemp_uq" ON "payout_requests" ("idempotency_key");
CREATE INDEX IF NOT EXISTS "payout_req_pub_idx" ON "payout_requests" ("publisher_org_id", "created_at");
