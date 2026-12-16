import { and, desc, eq } from "drizzle-orm";
import { notifications, type Database } from "@aarise/database";

export interface EmailNotificationAdapter {
  sendEmail(params: { to: string; subject: string; body: string }): Promise<{
    delivered: boolean;
    status: "sent_sandbox" | "failed";
  }>;
}

export class SandboxEmailAdapter implements EmailNotificationAdapter {
  async sendEmail(): Promise<{ delivered: boolean; status: "sent_sandbox" | "failed" }> {
    return { delivered: false, status: "sent_sandbox" };
  }
}

export async function createNotification(
  db: Database,
  params: {
    userId: string;
    organizationId?: string | null;
    category: string;
    title: string;
    body: string;
    channel: "in_app" | "email";
  },
  emailAdapter: EmailNotificationAdapter = new SandboxEmailAdapter(),
) {
  let deliveryStatus: "delivered_in_app" | "sent_sandbox" | "failed" = "delivered_in_app";
  if (params.channel === "email") {
    const res = await emailAdapter.sendEmail({
      to: params.userId,
      subject: params.title,
      body: params.body,
    });
    deliveryStatus = res.status;
  }

  const [row] = await db
    .insert(notifications)
    .values({
      userId: params.userId,
      organizationId: params.organizationId ?? null,
      category: params.category,
      title: params.title,
      body: params.body,
      channel: params.channel,
      deliveryStatus,
    })
    .returning();

  return row!;
}

export async function listUserNotifications(db: Database, userId: string) {
  return db
    .select()
    .from(notifications)
    .where(eq(notifications.userId, userId))
    .orderBy(desc(notifications.createdAt))
    .limit(50);
}

export async function markNotificationRead(
  db: Database,
  notificationId: string,
  userId: string,
) {
  const [updated] = await db
    .update(notifications)
    .set({ readAt: new Date() })
    .where(and(eq(notifications.id, notificationId), eq(notifications.userId, userId)))
    .returning();
  return updated ?? null;
}
