import { z } from "zod";

export const UuidSchema = z.string().uuid();

export const CurrencyCodeSchema = z.enum(["INR", "USD"]);
export type CurrencyCode = z.infer<typeof CurrencyCodeSchema>;

export const CountryCodeSchema = z
  .string()
  .length(2)
  .regex(/^[A-Z]{2}$/, "Must be ISO 3166-1 alpha-2 uppercase country code");
export type CountryCode = z.infer<typeof CountryCodeSchema>;

export const OrganizationCapabilitySchema = z.enum(["advertiser", "publisher"]);
export type OrganizationCapability = z.infer<typeof OrganizationCapabilitySchema>;

export const PublisherOwnershipTypeSchema = z.enum(["first_party", "third_party"]);
export type PublisherOwnershipType = z.infer<typeof PublisherOwnershipTypeSchema>;

export const EntityTypeSchema = z.enum(["individual", "business"]);
export type EntityType = z.infer<typeof EntityTypeSchema>;

export const LedgerDirectionSchema = z.enum(["debit", "credit"]);
export type LedgerDirection = z.infer<typeof LedgerDirectionSchema>;

export const ApiErrorDetailSchema = z.object({
  field: z.string().optional(),
  message: z.string(),
});

export const ApiErrorEnvelopeSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    request_id: z.string(),
    details: z.array(ApiErrorDetailSchema).default([]),
  }),
});

export type ApiErrorEnvelope = z.infer<typeof ApiErrorEnvelopeSchema>;

export interface ApiSuccessEnvelope<T> {
  data: T;
  request_id: string;
}

export const PaginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});
export type PaginationQuery = z.infer<typeof PaginationQuerySchema>;
