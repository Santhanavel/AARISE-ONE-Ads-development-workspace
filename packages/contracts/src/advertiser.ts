import { z } from "zod";
import { CountryCodeSchema, CurrencyCodeSchema, EntityTypeSchema, UuidSchema } from "./common";

// =============================================================================
// Advertiser Profile & Verification
// =============================================================================

export const VerificationStatusSchema = z.enum([
  "draft",
  "pending_review",
  "approved",
  "rejected",
  "resubmission_required",
]);
export type VerificationStatus = z.infer<typeof VerificationStatusSchema>;

export const UpsertAdvertiserProfileSchema = z.object({
  entityType: EntityTypeSchema,
  legalName: z.string().trim().min(2).max(180),
  displayName: z.string().trim().min(2).max(120),
  countryCode: CountryCodeSchema,
  currency: CurrencyCodeSchema,
  websiteUrl: z.string().trim().url().max(500),
  businessCategory: z.string().trim().min(2).max(100),
  contactName: z.string().trim().min(2).max(120),
  contactEmail: z.string().trim().email().max(255),
  contactPhone: z.string().trim().min(7).max(32),
  taxId: z.string().trim().max(64).optional(),
  addressLine1: z.string().trim().min(3).max(200),
  city: z.string().trim().min(2).max(100),
  state: z.string().trim().min(2).max(100),
  postalCode: z.string().trim().min(3).max(20),
});
export type UpsertAdvertiserProfileRequest = z.infer<typeof UpsertAdvertiserProfileSchema>;

// =============================================================================
// Campaigns, Pricing, Budgets & Scheduling
// =============================================================================

export const CampaignObjectiveSchema = z.enum(["awareness", "traffic", "promotion"]);
export type CampaignObjective = z.infer<typeof CampaignObjectiveSchema>;

export const PricingModelSchema = z.enum(["cpc", "cpm", "fixed_placement"]);
export type PricingModel = z.infer<typeof PricingModelSchema>;

export const CampaignApprovalStatusSchema = z.enum([
  "draft",
  "submitted",
  "under_review",
  "changes_required",
  "approved",
  "rejected",
]);
export type CampaignApprovalStatus = z.infer<typeof CampaignApprovalStatusSchema>;

export const CampaignFundingStatusSchema = z.enum(["unfunded", "pending_funding", "funded"]);
export type CampaignFundingStatus = z.infer<typeof CampaignFundingStatusSchema>;

export const CampaignActivationStatusSchema = z.enum([
  "inactive",
  "active",
  "paused",
  "archived",
]);
export type CampaignActivationStatus = z.infer<typeof CampaignActivationStatusSchema>;

export const EmergencyPauseStatusSchema = z.enum(["none", "paused"]);
export type EmergencyPauseStatus = z.infer<typeof EmergencyPauseStatusSchema>;

export const CampaignTargetingSchema = z.object({
  countries: z.array(CountryCodeSchema).min(1).default(["IN"]),
  languages: z.array(z.string().trim().min(2).max(10)).min(1).default(["en"]),
  devices: z.array(z.enum(["desktop", "mobile", "tablet"])).min(1).default(["desktop", "mobile"]),
  contextualCategories: z.array(z.string().trim().min(2).max(64)).default([]),
  contextualTopics: z.array(z.string().trim().min(2).max(64)).max(25).optional(),
  excludedTopics: z.array(z.string().trim().min(2).max(64)).max(25).optional(),
});
export type CampaignTargeting = z.infer<typeof CampaignTargetingSchema>;

export function isValidIanaTimezone(tz: string): boolean {
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export const CampaignBaseSchema = z.object({
  name: z.string().trim().min(3).max(140),
  objective: CampaignObjectiveSchema,
  pricingModel: PricingModelSchema,
  currency: CurrencyCodeSchema,
  unitPriceMinor: z.number().int().positive(),
  totalBudgetMinor: z.number().int().positive().max(100_000_000),
  dailyBudgetMinor: z.number().int().positive().nullable().optional(),
  fixedPlacementRef: z.string().trim().min(2).max(120).nullable().optional(),
  startAt: z.string().datetime(),
  endAt: z.string().datetime(),
  timezone: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .refine(isValidIanaTimezone, "Must be a valid IANA timezone (e.g., Asia/Kolkata)"),
  targeting: CampaignTargetingSchema.default({}),
});

export function validateCampaignBusinessRules(
  data: z.infer<typeof CampaignBaseSchema>,
  ctx: z.RefinementCtx,
): void {
  const start = new Date(data.startAt);
  const end = new Date(data.endAt);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["startAt"],
      message: "Invalid start or end timestamp",
    });
    return;
  }
  if (end <= start) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["endAt"],
      message: "Campaign endAt must be strictly after startAt",
    });
  }

  // Minimum total budget: 100.00 INR (10000 minor units)
  if (data.totalBudgetMinor < 10_000) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["totalBudgetMinor"],
      message: "Minimum total campaign budget is 10000 minor units (100.00 INR)",
    });
  }

  if (data.dailyBudgetMinor !== undefined && data.dailyBudgetMinor !== null) {
    if (data.pricingModel === "fixed_placement") {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["dailyBudgetMinor"],
        message: "Daily budget is not applicable to fixed_placement campaigns",
      });
    } else if (data.dailyBudgetMinor < 5_000) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["dailyBudgetMinor"],
        message: "Minimum daily budget is 5000 minor units (50.00 INR)",
      });
    } else if (data.dailyBudgetMinor > data.totalBudgetMinor) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["dailyBudgetMinor"],
        message: "Daily budget cannot exceed total campaign budget",
      });
    }
  }

  if (data.pricingModel === "cpc") {
    if (data.unitPriceMinor < 100) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["unitPriceMinor"],
        message: "Minimum CPC unit price is 100 minor units (1.00 INR)",
      });
    }
  } else if (data.pricingModel === "cpm") {
    if (data.unitPriceMinor < 1_000) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["unitPriceMinor"],
        message: "Minimum CPM unit price is 1000 minor units (10.00 INR per 1,000 impressions)",
      });
    }
  } else if (data.pricingModel === "fixed_placement") {
    if (data.unitPriceMinor < 50_000) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["unitPriceMinor"],
        message: "Minimum fixed-placement fee is 50000 minor units (500.00 INR)",
      });
    }
    if (data.totalBudgetMinor !== data.unitPriceMinor) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["totalBudgetMinor"],
        message: "For fixed_placement, totalBudgetMinor must equal unitPriceMinor",
      });
    }
    if (!data.fixedPlacementRef) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["fixedPlacementRef"],
        message: "fixedPlacementRef is required for fixed_placement campaigns",
      });
    }
  }
}

export const CreateCampaignSchema = CampaignBaseSchema.superRefine(validateCampaignBusinessRules);
export type CreateCampaignRequest = z.infer<typeof CreateCampaignSchema>;

export const UpdateCampaignSchema = CampaignBaseSchema.partial()
  .extend({
    budgetChangeReason: z.string().trim().max(240).optional(),
  });
export type UpdateCampaignRequest = z.infer<typeof UpdateCampaignSchema>;

// =============================================================================
// Creatives & Assets
// =============================================================================

export const CreativeFormatSchema = z.enum([
  "native",
  "product_card",
  "image_banner",
  "video",
  "text",
  "sponsored_listing",
]);
export type CreativeFormat = z.infer<typeof CreativeFormatSchema>;

export const CTA_PRESETS = [
  "Learn More",
  "Explore",
  "Enroll Now",
  "Get Started",
  "Shop Now",
  "Book Demo",
  "View Details",
] as const;
export const CtaPresetSchema = z.enum(CTA_PRESETS);
export type CtaPreset = z.infer<typeof CtaPresetSchema>;

export const CREATIVE_COPY_GUIDELINES = {
  headlineMax: 50,
  headlineRecommendedMin: 16,
  headlineRecommendedMax: 24,
  bodyMax: 100,
  bodyRecommendedMin: 32,
  bodyRecommendedMax: 48,
} as const;

export const ProductCardMetadataSchema = z.object({
  priceMinor: z.number().int().nonnegative().optional(),
  currency: CurrencyCodeSchema.default("INR"),
  badgeText: z.string().trim().min(1).max(24).optional(),
  categoryLabel: z.string().trim().min(1).max(40).optional(),
});
export type ProductCardMetadata = z.infer<typeof ProductCardMetadataSchema>;

export const CommonCreativeFieldsSchema = z.object({
  campaignId: UuidSchema,
  name: z.string().trim().min(2).max(120),
  headline: z.string().trim().min(3).max(CREATIVE_COPY_GUIDELINES.headlineMax),
  body: z.string().trim().min(5).max(CREATIVE_COPY_GUIDELINES.bodyMax),
  ctaText: CtaPresetSchema,
  destinationUrl: z.string().trim().url().max(1000),
  assetId: UuidSchema.nullable().optional(),
});

export const NativeSponsoredCardSchema = CommonCreativeFieldsSchema.extend({
  format: z.literal("native"),
  logoAssetId: UuidSchema.nullable().optional(),
});
export type NativeSponsoredCardInput = z.infer<typeof NativeSponsoredCardSchema>;

export const ProductCardSchema = CommonCreativeFieldsSchema.extend({
  format: z.literal("product_card"),
  assetId: UuidSchema,
  productMetadata: ProductCardMetadataSchema.optional(),
});
export type ProductCardInput = z.infer<typeof ProductCardSchema>;

export const CreateCreativeSchema = z
  .object({
    campaignId: UuidSchema,
    name: z.string().trim().min(2).max(120),
    format: CreativeFormatSchema,
    headline: z.string().trim().min(3).max(90),
    body: z.string().trim().min(5).max(240),
    ctaText: z.string().trim().min(2).max(32),
    destinationUrl: z.string().trim().url().max(1000),
    assetId: UuidSchema.nullable().optional(),
    logoAssetId: UuidSchema.nullable().optional(),
    productMetadata: ProductCardMetadataSchema.optional(),
  })
  .superRefine((data, ctx) => {
    if (
      (data.format === "image_banner" ||
        data.format === "video" ||
        data.format === "product_card") &&
      !data.assetId
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["assetId"],
        message:
          "An uploaded media assetId is required for image_banner, video, and product_card creatives",
      });
    }
  });
export type CreateCreativeRequest = z.infer<typeof CreateCreativeSchema>;

export const CreateCreativeVersionSchema = z.object({
  headline: z.string().trim().min(3).max(90),
  body: z.string().trim().min(5).max(240),
  ctaText: z.string().trim().min(2).max(32),
  destinationUrl: z.string().trim().url().max(1000),
  assetId: UuidSchema.nullable().optional(),
});
export type CreateCreativeVersionRequest = z.infer<typeof CreateCreativeVersionSchema>;

export const ModerationDecisionSchema = z.object({
  decision: z.enum(["approve", "reject", "request_changes"]),
  reasonCode: z.string().trim().min(2).max(64),
  notes: z.string().trim().min(3).max(1000),
});
export type ModerationDecisionRequest = z.infer<typeof ModerationDecisionSchema>;
