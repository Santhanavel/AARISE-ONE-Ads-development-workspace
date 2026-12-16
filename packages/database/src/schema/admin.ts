import {
  pgTable,
  uuid,
  varchar,
  text,
  boolean,
  timestamp,
  index,
} from "drizzle-orm/pg-core";
import { organizations, users } from "./core";
import {
  billingQualificationRecords,
  invalidTrafficCases,
  ledgerTransactions,
} from "./finance";

// =============================================================================
// 1. Support & Dispute Tickets
// =============================================================================

export const supportTickets = pgTable(
  "support_tickets",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id").references(() => organizations.id, {
      onDelete: "set null",
    }),
    createdByUserId: uuid("created_by_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    category: varchar("category", { length: 40 }).notNull(), // billing_dispute | traffic_dispute | moderation_appeal | technical | ad_report
    priority: varchar("priority", { length: 24 }).notNull().default("medium"), // low | medium | high | critical
    status: varchar("status", { length: 24 }).notNull().default("open"), // open | in_progress | escalated | resolved | closed
    subject: varchar("subject", { length: 180 }).notNull(),
    description: text("description").notNull(),
    assignedToUserId: uuid("assigned_to_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    ledgerTransactionId: uuid("ledger_transaction_id").references(
      () => ledgerTransactions.id,
      { onDelete: "set null" },
    ),
    billingQualificationId: uuid("billing_qualification_id").references(
      () => billingQualificationRecords.id,
      { onDelete: "set null" },
    ),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("support_tickets_org_idx").on(table.organizationId, table.createdAt),
    index("support_tickets_status_idx").on(table.status, table.priority),
  ],
);

export const supportTicketMessages = pgTable(
  "support_ticket_messages",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ticketId: uuid("ticket_id")
      .notNull()
      .references(() => supportTickets.id, { onDelete: "cascade" }),
    authorUserId: uuid("author_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    isInternalNote: boolean("is_internal_note").notNull().default(false),
    body: text("body").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("ticket_msgs_ticket_idx").on(table.ticketId, table.createdAt)],
);

// =============================================================================
// 2. Notifications
// =============================================================================

export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    organizationId: uuid("organization_id").references(() => organizations.id, {
      onDelete: "cascade",
    }),
    category: varchar("category", { length: 48 }).notNull(),
    title: varchar("title", { length: 160 }).notNull(),
    body: text("body").notNull(),
    channel: varchar("channel", { length: 24 }).notNull().default("in_app"), // in_app | email
    deliveryStatus: varchar("delivery_status", { length: 24 })
      .notNull()
      .default("delivered_in_app"), // pending | delivered_in_app | sent_sandbox | failed
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("notifications_user_idx").on(table.userId, table.createdAt)],
);

// =============================================================================
// 3. Platform Emergency Kill Switches & Fraud Case Notes
// =============================================================================

export const platformKillSwitches = pgTable("platform_kill_switches", {
  switchKey: varchar("switch_key", { length: 64 }).primaryKey(), // delivery_service | event_ingestion | payment_adapters | payout_adapters
  isHalted: boolean("is_halted").notNull().default(false),
  reason: text("reason"),
  updatedByUserId: uuid("updated_by_user_id").references(() => users.id, {
    onDelete: "set null",
  }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const fraudCaseNotes = pgTable(
  "fraud_case_notes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    caseId: uuid("case_id")
      .notNull()
      .references(() => invalidTrafficCases.id, { onDelete: "cascade" }),
    authorUserId: uuid("author_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    note: text("note").notNull(),
    newReviewStatus: varchar("new_review_status", { length: 24 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("fraud_notes_case_idx").on(table.caseId, table.createdAt)],
);
