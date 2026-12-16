import { sql } from "drizzle-orm";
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
  check,
} from "drizzle-orm/pg-core";
import { campaigns, creatives } from "./advertiser";
import { organizations, revenueShareAgreements, users } from "./core";
import { adUnits, publisherProperties } from "./publisher";

// =============================================================================
// 1. Durable Measurement Events, IVT & Billing Qualification
// =============================================================================

export const measurementEvents = pgTable(
  "measurement_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    eventId: uuid("event_id").notNull(),
    eventType: varchar("event_type", { length: 32 }).notNull(),
    deliveryId: uuid("delivery_id").notNull(),
    publisherOrgId: uuid("publisher_org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "restrict" }),
    propertyId: uuid("property_id")
      .notNull()
      .references(() => publisherProperties.id, { onDelete: "restrict" }),
    adUnitId: uuid("ad_unit_id")
      .notNull()
      .references(() => adUnits.id, { onDelete: "restrict" }),
    campaignId: uuid("campaign_id").references(() => campaigns.id, { onDelete: "restrict" }),
    creativeId: uuid("creative_id").references(() => creatives.id, { onDelete: "restrict" }),
    schemaVersion: varchar("schema_version", { length: 16 }).notNull(),
    sdkVersion: varchar("sdk_version", { length: 16 }).notNull(),
    eventTime: timestamp("event_time", { withTimezone: true }).notNull(),
    receivedAt: timestamp("received_at", { withTimezone: true }).notNull().defaultNow(),
    isTest: boolean("is_test").notNull().default(false),
    dedupeKey: varchar("dedupe_key", { length: 128 }).notNull(),
    processingState: varchar("processing_state", { length: 32 }).notNull().default("received"),
    ivtStatus: varchar("ivt_status", { length: 24 }).notNull().default("clean"), // clean | suspect | invalid
    ivtScore: integer("ivt_score").notNull().default(0),
    ivtReasons: jsonb("ivt_reasons").$type<string[]>().notNull().default([]),
    context: jsonb("context").$type<Record<string, unknown>>().notNull().default({}),
  },
  (table) => [
    uniqueIndex("measurement_events_event_id_uq").on(table.eventId),
    uniqueIndex("measurement_events_dedupe_uq").on(table.dedupeKey),
    index("measurement_events_delivery_idx").on(table.deliveryId),
    index("measurement_events_campaign_idx").on(table.campaignId, table.receivedAt),
  ],
);

export const invalidTrafficCases = pgTable(
  "invalid_traffic_cases",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => measurementEvents.id, { onDelete: "cascade" }),
    publisherOrgId: uuid("publisher_org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "restrict" }),
    propertyId: uuid("property_id")
      .notNull()
      .references(() => publisherProperties.id, { onDelete: "restrict" }),
    adUnitId: uuid("ad_unit_id")
      .notNull()
      .references(() => adUnits.id, { onDelete: "restrict" }),
    campaignId: uuid("campaign_id").references(() => campaigns.id, { onDelete: "set null" }),
    ruleCode: varchar("rule_code", { length: 64 }).notNull(),
    severity: varchar("severity", { length: 16 }).notNull(), // low | medium | high
    riskScore: integer("risk_score").notNull(),
    reviewStatus: varchar("review_status", { length: 24 }).notNull().default("open"),
    evidence: jsonb("evidence").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("ivt_cases_pub_idx").on(table.publisherOrgId, table.createdAt)],
);

export const billingQualificationRecords = pgTable(
  "billing_qualification_records",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    eventId: uuid("event_id").references(() => measurementEvents.id, { onDelete: "restrict" }),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "restrict" }),
    publisherOrgId: uuid("publisher_org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "restrict" }),
    pricingModel: varchar("pricing_model", { length: 32 }).notNull(),
    billableQuantity: integer("billable_quantity").notNull(),
    grossAmountMinor: integer("gross_amount_minor").notNull(),
    currency: varchar("currency", { length: 3 }).notNull(),
    idempotencyKey: varchar("idempotency_key", { length: 160 }).notNull(),
    status: varchar("status", { length: 24 }).notNull().default("qualified"), // qualified | reversed
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("billing_qual_idemp_uq").on(table.idempotencyKey),
    index("billing_qual_campaign_idx").on(table.campaignId, table.createdAt),
  ],
);

// =============================================================================
// 2. Immutable Double-Entry Financial Ledger
// =============================================================================

export const ledgerAccounts = pgTable(
  "ledger_accounts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id").references(() => organizations.id, {
      onDelete: "restrict",
    }),
    accountType: varchar("account_type", { length: 40 }).notNull(),
    currency: varchar("currency", { length: 3 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("ledger_accounts_org_type_curr_uq").on(
      table.organizationId,
      table.accountType,
      table.currency,
    ),
  ],
);

export const ledgerTransactions = pgTable(
  "ledger_transactions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    transactionType: varchar("transaction_type", { length: 40 }).notNull(),
    referenceType: varchar("reference_type", { length: 40 }).notNull(),
    referenceId: varchar("reference_id", { length: 128 }).notNull(),
    idempotencyKey: varchar("idempotency_key", { length: 160 }).notNull(),
    currency: varchar("currency", { length: 3 }).notNull(),
    isSandbox: boolean("is_sandbox").notNull().default(true),
    actorUserId: uuid("actor_user_id").references(() => users.id, { onDelete: "set null" }),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
    effectiveAt: timestamp("effective_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("ledger_tx_idemp_uq").on(table.idempotencyKey),
    index("ledger_tx_ref_idx").on(table.referenceType, table.referenceId),
  ],
);

export const ledgerEntries = pgTable(
  "ledger_entries",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    transactionId: uuid("transaction_id")
      .notNull()
      .references(() => ledgerTransactions.id, { onDelete: "restrict" }),
    ledgerAccountId: uuid("ledger_account_id")
      .notNull()
      .references(() => ledgerAccounts.id, { onDelete: "restrict" }),
    organizationId: uuid("organization_id").references(() => organizations.id, {
      onDelete: "restrict",
    }),
    direction: varchar("direction", { length: 8 }).notNull(), // debit | credit
    amountMinor: integer("amount_minor").notNull(),
    currency: varchar("currency", { length: 3 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("ledger_entries_tx_idx").on(table.transactionId),
    index("ledger_entries_acct_idx").on(table.ledgerAccountId, table.createdAt),
    check("ledger_entries_amount_pos", sql`${table.amountMinor} > 0`),
  ],
);

// =============================================================================
// 3. Wallets, Budget Reservations, CPM Buckets & Publisher Earnings
// =============================================================================

export const advertiserWallets = pgTable(
  "advertiser_wallets",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "restrict" }),
    currency: varchar("currency", { length: 3 }).notNull(),
    availableMinor: integer("available_minor").notNull().default(0),
    reservedMinor: integer("reserved_minor").notNull().default(0),
    spentMinor: integer("spent_minor").notNull().default(0),
    isSandbox: boolean("is_sandbox").notNull().default(true),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("adv_wallets_org_curr_uq").on(table.organizationId, table.currency),
    check("adv_wallets_avail_nonneg", sql`${table.availableMinor} >= 0`),
    check("adv_wallets_res_nonneg", sql`${table.reservedMinor} >= 0`),
  ],
);

export const campaignBudgetReservations = pgTable(
  "campaign_budget_reservations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "restrict" }),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "restrict" }),
    currency: varchar("currency", { length: 3 }).notNull(),
    reservedMinor: integer("reserved_minor").notNull().default(0),
    consumedMinor: integer("consumed_minor").notNull().default(0),
    releasedMinor: integer("released_minor").notNull().default(0),
    state: varchar("state", { length: 24 }).notNull().default("active"), // active | exhausted | released
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("camp_budget_res_camp_uq").on(table.campaignId),
    check("camp_res_bounds", sql`${table.consumedMinor} + ${table.releasedMinor} <= ${table.reservedMinor}`),
  ],
);

export const cpmAccumulationBuckets = pgTable(
  "cpm_accumulation_buckets",
  {
    campaignId: uuid("campaign_id")
      .primaryKey()
      .references(() => campaigns.id, { onDelete: "restrict" }),
    accumulatedImpressions: integer("accumulated_impressions").notNull().default(0),
    billedImpressions: integer("billed_impressions").notNull().default(0),
    billedMinorTotal: integer("billed_minor_total").notNull().default(0),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
);

export const publisherEarnings = pgTable(
  "publisher_earnings",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    billingQualificationId: uuid("billing_qualification_id")
      .notNull()
      .references(() => billingQualificationRecords.id, { onDelete: "restrict" }),
    publisherOrgId: uuid("publisher_org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "restrict" }),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "restrict" }),
    revenueShareAgreementId: uuid("revenue_share_agreement_id")
      .notNull()
      .references(() => revenueShareAgreements.id, { onDelete: "restrict" }),
    currency: varchar("currency", { length: 3 }).notNull(),
    grossAmountMinor: integer("gross_amount_minor").notNull(),
    publisherShareMinor: integer("publisher_share_minor").notNull(),
    platformShareMinor: integer("platform_share_minor").notNull(),
    status: varchar("status", { length: 24 }).notNull().default("pending"), // pending | finalized | payable | reversed
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("pub_earnings_qual_uq").on(table.billingQualificationId),
    index("pub_earnings_org_idx").on(table.publisherOrgId, table.createdAt),
  ],
);

// =============================================================================
// 4. Refunds, Sandbox Payment Intents & Payout Requests
// =============================================================================

export const refundRecords = pgTable(
  "refund_records",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "restrict" }),
    originalTransactionId: uuid("original_transaction_id")
      .notNull()
      .references(() => ledgerTransactions.id, { onDelete: "restrict" }),
    reversalTransactionId: uuid("reversal_transaction_id")
      .notNull()
      .references(() => ledgerTransactions.id, { onDelete: "restrict" }),
    amountMinor: integer("amount_minor").notNull(),
    currency: varchar("currency", { length: 3 }).notNull(),
    reasonCode: varchar("reason_code", { length: 64 }).notNull(),
    disputeRef: varchar("dispute_ref", { length: 128 }),
    idempotencyKey: varchar("idempotency_key", { length: 160 }).notNull(),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("refund_records_idemp_uq").on(table.idempotencyKey),
    index("refund_records_orig_tx_idx").on(table.originalTransactionId),
  ],
);

export const sandboxPaymentIntents = pgTable(
  "sandbox_payment_intents",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "restrict" }),
    provider: varchar("provider", { length: 40 }).notNull().default("sandbox_razorpay"),
    providerRef: varchar("provider_ref", { length: 128 }).notNull(),
    amountMinor: integer("amount_minor").notNull(),
    currency: varchar("currency", { length: 3 }).notNull(),
    status: varchar("status", { length: 24 }).notNull().default("settled"),
    idempotencyKey: varchar("idempotency_key", { length: 160 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("sandbox_pi_idemp_uq").on(table.idempotencyKey),
    uniqueIndex("sandbox_pi_ref_uq").on(table.providerRef),
  ],
);

export const payoutRequests = pgTable(
  "payout_requests",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    publisherOrgId: uuid("publisher_org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "restrict" }),
    amountMinor: integer("amount_minor").notNull(),
    currency: varchar("currency", { length: 3 }).notNull(),
    status: varchar("status", { length: 24 }).notNull().default("requested"), // requested | approved | settled_sandbox | rejected
    providerRef: varchar("provider_ref", { length: 128 }),
    idempotencyKey: varchar("idempotency_key", { length: 160 }).notNull(),
    requestedBy: uuid("requested_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    approvedBy: uuid("approved_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("payout_req_idemp_uq").on(table.idempotencyKey),
    index("payout_req_pub_idx").on(table.publisherOrgId, table.createdAt),
  ],
);
