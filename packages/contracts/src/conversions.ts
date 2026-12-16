import { z } from "zod";
import { CurrencyCodeSchema, UuidSchema } from "./common";

export const CONVERSION_EVENT_NAMES = [
  "page_view",
  "lead_submitted",
  "signup_completed",
  "course_enrolled",
  "demo_booked",
  "order_created",
] as const;
export const ConversionEventNameSchema = z.enum(CONVERSION_EVENT_NAMES);
export type ConversionEventName = z.infer<typeof ConversionEventNameSchema>;

export const ConsentBasisSchema = z.enum(["opt_in", "legitimate_interest", "contractual"]);
export type ConsentBasis = z.infer<typeof ConsentBasisSchema>;

export const ConversionValidationStatusSchema = z.enum([
  "received",
  "validated",
  "attributed",
  "unattributed",
  "duplicate",
  "rejected",
  "reconciliation_pending",
]);
export type ConversionValidationStatus = z.infer<typeof ConversionValidationStatusSchema>;

export const PixelConversionRequestSchema = z
  .object({
    pixelId: UuidSchema,
    eventId: z.string().trim().min(6).max(128),
    eventName: ConversionEventNameSchema,
    aariseRef: z
      .string()
      .trim()
      .regex(/^ref_[A-Za-z0-9_-]{32,128}$/, "Invalid opaque click reference")
      .optional(),
    eventTimestamp: z.string().datetime(),
    valueMinor: z.number().int().nonnegative().max(100_000_000).optional(),
    currency: CurrencyCodeSchema.optional(),
    consentState: z.enum(["granted", "denied"]),
    consentToken: z.string().trim().min(16).max(2048),
    isTest: z.boolean().default(true),
  })
  .strict();
export type PixelConversionRequest = z.infer<typeof PixelConversionRequestSchema>;

export const CapiConversionRequestSchema = z
  .object({
    pixelId: UuidSchema,
    eventId: z.string().trim().min(6).max(128),
    eventName: ConversionEventNameSchema,
    aariseRef: z
      .string()
      .trim()
      .regex(/^ref_[A-Za-z0-9_-]{32,128}$/, "Invalid opaque click reference")
      .optional(),
    eventTimestamp: z.string().datetime(),
    valueMinor: z.number().int().nonnegative().max(100_000_000).optional(),
    currency: CurrencyCodeSchema.optional(),
    consentSignals: z
      .object({
        conversionTrackingAllowed: z.boolean(),
        consentBasis: ConsentBasisSchema,
        consentToken: z.string().trim().min(16).max(2048).optional(),
        subjectId: z.string().trim().min(4).max(128).optional(),
      })
      .strict(),
    isTest: z.boolean().default(true),
  })
  .strict();
export type CapiConversionRequest = z.infer<typeof CapiConversionRequestSchema>;

export const CreateConversionPixelSchema = z.object({
  name: z.string().trim().min(2).max(120),
  allowedOrigins: z.array(z.string().trim().url().max(300)).max(20).default([]),
  clickAttributionDays: z.number().int().min(1).max(30).default(7),
  allowedCapiBases: z.array(ConsentBasisSchema).min(1).default(["opt_in"]),
});
export type CreateConversionPixelRequest = z.infer<typeof CreateConversionPixelSchema>;

export const UpdateConversionPixelSchema = z.object({
  status: z.enum(["active", "disabled"]).optional(),
  allowedOrigins: z.array(z.string().trim().url().max(300)).max(20).optional(),
  clickAttributionDays: z.number().int().min(1).max(30).optional(),
});
export type UpdateConversionPixelRequest = z.infer<typeof UpdateConversionPixelSchema>;
