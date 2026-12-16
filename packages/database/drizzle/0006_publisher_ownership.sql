-- Phase 9 / Portal Redesign: Publisher Ownership Classification
ALTER TABLE "organizations"
  ADD COLUMN IF NOT EXISTS "publisher_ownership_type" varchar(32) NOT NULL DEFAULT 'third_party';

CREATE INDEX IF NOT EXISTS "organizations_pub_ownership_idx"
  ON "organizations" ("publisher_ownership_type");
