import { z } from "zod";
import { CountryCodeSchema, CurrencyCodeSchema, EntityTypeSchema, UuidSchema } from "./common";
import { CreativeFormatSchema } from "./advertiser";

export const STANDARD_AD_CATEGORIES = [
  "general",
  "education",
  "technology",
  "finance",
  "health",
  "ecommerce",
  "career_jobs",
  "software_saas",
  "gambling",
  "adult",
  "crypto_high_risk",
  "political",
  "alcohol_tobacco",
] as const;

export const StandardAdCategorySchema = z.enum(STANDARD_AD_CATEGORIES);
export type StandardAdCategory = z.infer<typeof StandardAdCategorySchema>;

export const SENSITIVE_AD_CATEGORIES: readonly StandardAdCategory[] = [
  "gambling",
  "adult",
  "crypto_high_risk",
  "political",
  "alcohol_tobacco",
];

// =============================================================================
// Publisher Profile
// =============================================================================

export const UpsertPublisherProfileSchema = z.object({
  entityType: EntityTypeSchema,
  legalName: z.string().trim().min(2).max(180),
  displayName: z.string().trim().min(2).max(120),
  countryCode: CountryCodeSchema,
  currency: CurrencyCodeSchema,
  websiteUrl: z.string().trim().url().max(500).optional(),
  publisherCategory: StandardAdCategorySchema.default("general"),
  contactName: z.string().trim().min(2).max(120),
  contactEmail: z.string().trim().email().max(255),
  contactPhone: z.string().trim().min(7).max(32),
  taxId: z.string().trim().max(64).optional(),
  addressLine1: z.string().trim().min(3).max(200),
  city: z.string().trim().min(2).max(100),
  state: z.string().trim().min(2).max(100),
  postalCode: z.string().trim().min(3).max(20),
});
export type UpsertPublisherProfileRequest = z.infer<typeof UpsertPublisherProfileSchema>;

// =============================================================================
// Properties & Verification
// =============================================================================

export const PropertyTypeSchema = z.enum(["website", "android_app", "ios_app"]);
export type PropertyType = z.infer<typeof PropertyTypeSchema>;

export const AudienceContextSchema = z.enum([
  "general",
  "student_portal",
  "institute_portal",
]);
export type AudienceContext = z.infer<typeof AudienceContextSchema>;

export const VerificationMethodSchema = z.enum([
  "dns_txt",
  "html_meta",
  "verification_file",
  "app_store_evidence",
]);
export type VerificationMethod = z.infer<typeof VerificationMethodSchema>;

export const CreatePropertySchema = z
  .object({
    propertyType: PropertyTypeSchema,
    displayName: z.string().trim().min(2).max(120),
    domainOrPackage: z.string().trim().min(3).max(255),
    storeUrl: z.string().trim().url().max(500).nullable().optional(),
    category: StandardAdCategorySchema.default("general"),
    audienceContext: AudienceContextSchema.default("general"),
    countryCodes: z.array(CountryCodeSchema).min(1).default(["IN"]),
    languages: z.array(z.string().trim().min(2).max(10)).min(1).default(["en"]),
  })
  .superRefine((data, ctx) => {
    if (data.propertyType !== "website") {
      // Android/iOS package/bundle identifier validation (reverse-domain style)
      if (!/^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z0-9_-]+)+$/.test(data.domainOrPackage)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["domainOrPackage"],
          message: "App package/bundle identifier must use reverse-domain format (e.g., com.example.app)",
        });
      }
    }
  });
export type CreatePropertyRequest = z.infer<typeof CreatePropertySchema>;

export const CreateVerificationChallengeSchema = z.object({
  method: VerificationMethodSchema,
});
export type CreateVerificationChallengeRequest = z.infer<
  typeof CreateVerificationChallengeSchema
>;

export const VerifyPropertyChallengeSchema = z.object({
  challengeId: UuidSchema,
  appEvidenceToken: z.string().trim().min(8).max(512).optional(),
});
export type VerifyPropertyChallengeRequest = z.infer<typeof VerifyPropertyChallengeSchema>;

// =============================================================================
// Ad Units & Restrictions
// =============================================================================

export const PlacementTypeSchema = z.enum([
  "banner",
  "video",
  "native_card",
  "text_block",
  "sponsored_listing",
]);
export type PlacementType = z.infer<typeof PlacementTypeSchema>;

export const CreateAdUnitSchema = z.object({
  propertyId: UuidSchema,
  name: z.string().trim().min(2).max(120),
  placementType: PlacementTypeSchema,
  supportedFormats: z.array(CreativeFormatSchema).min(1),
  width: z.number().int().min(0).max(2400).default(0),
  height: z.number().int().min(0).max(2400).default(0),
  isResponsive: z.boolean().default(true),
  deviceTargets: z
    .array(z.enum(["desktop", "mobile", "tablet"]))
    .min(1)
    .default(["desktop", "mobile"]),
  label: z.enum(["Sponsored", "Advertisement"]).default("Sponsored"),
  description: z.string().trim().max(300).optional(),
  testModeEnabled: z.boolean().default(true),
});
export type CreateAdUnitRequest = z.infer<typeof CreateAdUnitSchema>;

export const UpdateAdUnitSchema = CreateAdUnitSchema.omit({ propertyId: true }).partial();
export type UpdateAdUnitRequest = z.infer<typeof UpdateAdUnitSchema>;

export const UpdateRestrictionsSchema = z.object({
  blockedCategories: z.array(StandardAdCategorySchema).default([]),
  blockedAdvertiserOrgIds: z.array(UuidSchema).default([]),
  allowedFormats: z.array(CreativeFormatSchema).min(1).optional(),
  sensitiveCategoriesBlocked: z.boolean().default(true),
});
export type UpdateRestrictionsRequest = z.infer<typeof UpdateRestrictionsSchema>;
