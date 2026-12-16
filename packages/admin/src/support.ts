import { and, desc, eq } from "drizzle-orm";
import { PERMISSIONS } from "@aarise/contracts";
import {
  auditLogs,
  supportTicketMessages,
  supportTickets,
  type Database,
} from "@aarise/database";
import {
  AuthError,
  getOrgMembership,
  requireOrgPermission,
  requireStaffPermission,
  type RequestContext,
} from "@aarise/auth";

export async function createSupportTicket(
  db: Database,
  userId: string,
  organizationId: string | null,
  input: {
    category: "billing_dispute" | "traffic_dispute" | "moderation_appeal" | "technical" | "ad_report";
    priority: "low" | "medium" | "high" | "critical";
    subject: string;
    description: string;
    ledgerTransactionId?: string;
    billingQualificationId?: string;
  },
  ctx: RequestContext,
) {
  if (organizationId) {
    const membership = await getOrgMembership(db, organizationId, userId);
    requireOrgPermission(membership, PERMISSIONS.ORG_READ);
  }

  return db.transaction(async (tx) => {
    const [ticket] = await tx
      .insert(supportTickets)
      .values({
        organizationId,
        createdByUserId: userId,
        category: input.category,
        priority: input.priority,
        status: "open",
        subject: input.subject,
        description: input.description,
        ledgerTransactionId: input.ledgerTransactionId ?? null,
        billingQualificationId: input.billingQualificationId ?? null,
      })
      .returning();

    await tx.insert(auditLogs).values({
      actorUserId: userId,
      organizationId,
      action: "support.ticket_created",
      targetType: "support_ticket",
      targetId: ticket!.id,
      requestId: ctx.requestId,
      ipHash: ctx.ipHash ?? null,
      metadata: { category: input.category, priority: input.priority },
    });

    return ticket!;
  });
}

export async function listOrganizationTickets(
  db: Database,
  organizationId: string,
  userId: string,
) {
  const membership = await getOrgMembership(db, organizationId, userId);
  requireOrgPermission(membership, PERMISSIONS.ORG_READ);

  return db
    .select()
    .from(supportTickets)
    .where(eq(supportTickets.organizationId, organizationId))
    .orderBy(desc(supportTickets.createdAt));
}

export async function getTicketThreadForOrg(
  db: Database,
  organizationId: string,
  ticketId: string,
  userId: string,
) {
  const membership = await getOrgMembership(db, organizationId, userId);
  requireOrgPermission(membership, PERMISSIONS.ORG_READ);

  const [ticket] = await db
    .select()
    .from(supportTickets)
    .where(
      and(
        eq(supportTickets.id, ticketId),
        eq(supportTickets.organizationId, organizationId),
      ),
    )
    .limit(1);

  if (!ticket) throw new AuthError("NOT_FOUND", "Support ticket not found", 404);

  // Never expose internal staff notes to tenant users
  const messages = await db
    .select()
    .from(supportTicketMessages)
    .where(
      and(
        eq(supportTicketMessages.ticketId, ticket.id),
        eq(supportTicketMessages.isInternalNote, false),
      ),
    );

  return { ticket, messages };
}

export async function listAllTicketsAdmin(
  db: Database,
  staffRoles: readonly string[],
  mfaVerified: boolean,
) {
  requireStaffPermission(staffRoles, PERMISSIONS.ADMIN_SUPPORT_OPERATE, mfaVerified);
  return db.select().from(supportTickets).orderBy(desc(supportTickets.createdAt)).limit(100);
}

export async function replySupportTicketAdmin(
  db: Database,
  ticketId: string,
  staffUserId: string,
  staffRoles: readonly string[],
  mfaVerified: boolean,
  input: {
    body: string;
    isInternalNote?: boolean;
    newStatus?: "open" | "in_progress" | "escalated" | "resolved" | "closed";
  },
  ctx: RequestContext,
) {
  requireStaffPermission(staffRoles, PERMISSIONS.ADMIN_SUPPORT_OPERATE, mfaVerified);

  const [ticket] = await db
    .select()
    .from(supportTickets)
    .where(eq(supportTickets.id, ticketId))
    .limit(1);

  if (!ticket) throw new AuthError("NOT_FOUND", "Support ticket not found", 404);

  return db.transaction(async (tx) => {
    const [msg] = await tx
      .insert(supportTicketMessages)
      .values({
        ticketId,
        authorUserId: staffUserId,
        isInternalNote: Boolean(input.isInternalNote),
        body: input.body,
      })
      .returning();

    if (input.newStatus) {
      await tx
        .update(supportTickets)
        .set({ status: input.newStatus, assignedToUserId: staffUserId, updatedAt: new Date() })
        .where(eq(supportTickets.id, ticketId));
    }

    await tx.insert(auditLogs).values({
      actorUserId: staffUserId,
      organizationId: ticket.organizationId,
      action: "support.ticket_staff_reply",
      targetType: "support_ticket",
      targetId: ticketId,
      requestId: ctx.requestId,
      ipHash: ctx.ipHash ?? null,
      metadata: { isInternalNote: Boolean(input.isInternalNote), newStatus: input.newStatus },
    });

    return msg!;
  });
}
