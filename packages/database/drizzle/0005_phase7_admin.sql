-- AARISE ONE Ads — Phase 7 Admin, Support, Notifications & Kill Switches Migration
-- Preserves all Phase 1–6 structures; additive only.

CREATE TABLE IF NOT EXISTS "support_tickets" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid REFERENCES "organizations"("id") ON DELETE SET NULL,
  "created_by_user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
  "category" varchar(40) NOT NULL,
  "priority" varchar(24) DEFAULT 'medium' NOT NULL,
  "status" varchar(24) DEFAULT 'open' NOT NULL,
  "subject" varchar(180) NOT NULL,
  "description" text NOT NULL,
  "assigned_to_user_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "ledger_transaction_id" uuid REFERENCES "ledger_transactions"("id") ON DELETE SET NULL,
  "billing_qualification_id" uuid REFERENCES "billing_qualification_records"("id") ON DELETE SET NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "support_tickets_org_idx" ON "support_tickets" ("organization_id", "created_at");
CREATE INDEX IF NOT EXISTS "support_tickets_status_idx" ON "support_tickets" ("status", "priority");

CREATE TABLE IF NOT EXISTS "support_ticket_messages" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "ticket_id" uuid NOT NULL REFERENCES "support_tickets"("id") ON DELETE CASCADE,
  "author_user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
  "is_internal_note" boolean DEFAULT false NOT NULL,
  "body" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "ticket_msgs_ticket_idx" ON "support_ticket_messages" ("ticket_id", "created_at");

CREATE TABLE IF NOT EXISTS "notifications" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "organization_id" uuid REFERENCES "organizations"("id") ON DELETE CASCADE,
  "category" varchar(48) NOT NULL,
  "title" varchar(160) NOT NULL,
  "body" text NOT NULL,
  "channel" varchar(24) DEFAULT 'in_app' NOT NULL,
  "delivery_status" varchar(24) DEFAULT 'delivered_in_app' NOT NULL,
  "read_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "notifications_user_idx" ON "notifications" ("user_id", "created_at");

CREATE TABLE IF NOT EXISTS "platform_kill_switches" (
  "switch_key" varchar(64) PRIMARY KEY NOT NULL,
  "is_halted" boolean DEFAULT false NOT NULL,
  "reason" text,
  "updated_by_user_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "fraud_case_notes" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "case_id" uuid NOT NULL REFERENCES "invalid_traffic_cases"("id") ON DELETE CASCADE,
  "author_user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
  "note" text NOT NULL,
  "new_review_status" varchar(24) NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "fraud_notes_case_idx" ON "fraud_case_notes" ("case_id", "created_at");
