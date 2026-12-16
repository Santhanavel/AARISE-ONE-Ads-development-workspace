import { z } from "zod";
import { UuidSchema } from "./common";

export const EVENT_SCHEMA_VERSION = "1.0.0" as const;

export const MeasurementEventTypeSchema = z.enum([
  "render_attempt",
  "impression_eligible",
  "impression",
  "click",
  "sdk_error",
  "invalid_token",
]);
export type MeasurementEventType = z.infer<typeof MeasurementEventTypeSchema>;

export const MeasurementEventSchema = z.object({
  eventId: UuidSchema,
  eventType: MeasurementEventTypeSchema,
  deliveryId: UuidSchema,
  deliveryToken: z.string().min(10).max(2048).optional(),
  publisherId: UuidSchema,
  propertyId: UuidSchema,
  adUnitId: UuidSchema,
  sdkVersion: z.string().trim().regex(/^\d+\.\d+\.\d+$/),
  schemaVersion: z.literal(EVENT_SCHEMA_VERSION),
  eventTimestamp: z.string().datetime(),
  isTest: z.boolean().default(false),
  context: z
    .object({
      viewportRatio: z.number().min(0).max(1).optional(),
      visibleDurationMs: z.number().int().min(0).max(3_600_000).optional(),
      errorCode: z.string().max(64).optional(),
    })
    .optional(),
});
export type MeasurementEvent = z.infer<typeof MeasurementEventSchema>;

export const EventBatchRequestSchema = z.object({
  events: z.array(MeasurementEventSchema).min(1).max(50),
});
export type EventBatchRequest = z.infer<typeof EventBatchRequestSchema>;
