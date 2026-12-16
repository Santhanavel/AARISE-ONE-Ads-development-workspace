import { z } from "zod";
import { CountryCodeSchema, UuidSchema } from "./common";
import { CreativeFormatSchema, ProductCardMetadataSchema } from "./advertiser";
import { StandardAdCategorySchema } from "./publisher";

export const PlacementContextSchema = z.enum([
  "general",
  "student_dashboard",
  "student_resources",
  "institute_dashboard",
  "institute_resources",
  // Prohibited zones (rejected by delivery engine)
  "mock_test",
  "omr_screen",
  "ai_tutor_answer",
]);
export type PlacementContext = z.infer<typeof PlacementContextSchema>;

export const PROHIBITED_PLACEMENT_CONTEXTS: readonly PlacementContext[] = [
  "mock_test",
  "omr_screen",
  "ai_tutor_answer",
];

export const DeliveryRequestSchema = z
  .object({
    publisherId: UuidSchema,
    propertyId: UuidSchema,
    adUnitId: UuidSchema,
    sdkVersion: z.string().trim().regex(/^\d+\.\d+\.\d+$/, "Must be semver (e.g., 1.0.0)"),
    supportedFormats: z.array(CreativeFormatSchema).min(1),
    contextCategory: StandardAdCategorySchema.default("general"),
    contextTopics: z.array(z.string().trim().min(2).max(64)).max(20).optional(),
    language: z.string().trim().min(2).max(10).default("en"),
    countryCode: CountryCodeSchema.default("IN"),
    deviceClass: z.enum(["desktop", "mobile", "tablet"]).default("desktop"),
    placementContext: PlacementContextSchema.default("general"),
    consentSignals: z
      .object({
        contextualOnly: z.boolean().default(true),
        personalizationAllowed: z.boolean().default(false),
      })
      .default({ contextualOnly: true, personalizationAllowed: false }),
    // Privacy-preserving pseudonymous key (never email, phone, or student ID)
    frequencyKey: z
      .string()
      .trim()
      .min(8)
      .max(64)
      .regex(/^[a-zA-Z0-9_-]+$/, "Must be an opaque alphanumeric identifier")
      .optional(),
    testMode: z.boolean().default(false),
    requestNonce: z.string().trim().min(8).max(128),
    requestTimestamp: z.string().datetime(),
  })
  .strict();

export type DeliveryRequest = z.infer<typeof DeliveryRequestSchema>;

export const DeliveredAdPayloadSchema = z.object({
  campaignId: UuidSchema.nullable(),
  creativeId: UuidSchema,
  creativeVersion: z.number().int().positive(),
  format: CreativeFormatSchema,
  label: z.enum(["Sponsored", "Advertisement"]),
  headline: z.string(),
  body: z.string(),
  ctaText: z.string(),
  destinationUrl: z.string().url(),
  assetId: UuidSchema.nullable(),
  assetUrl: z.string().optional(),
  advertiserDisplayName: z.string().optional(),
  logoAssetUrl: z.string().optional(),
  productMetadata: ProductCardMetadataSchema.optional(),
  isTest: z.boolean(),
  isHouseAd: z.boolean(),
});
export type DeliveredAdPayload = z.infer<typeof DeliveredAdPayloadSchema>;

export const DeliveryResponseSchema = z.object({
  decision: z.enum(["filled", "house_ad", "no_fill"]),
  deliveryId: UuidSchema,
  reasonCategory: z.string().optional(),
  ad: DeliveredAdPayloadSchema.optional(),
  deliveryToken: z.string().optional(),
  expiresAt: z.string().datetime().optional(),
  cacheControl: z.string(),
});
export type DeliveryResponse = z.infer<typeof DeliveryResponseSchema>;
