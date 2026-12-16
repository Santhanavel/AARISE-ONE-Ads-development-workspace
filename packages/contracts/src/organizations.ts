import { z } from "zod";
import { CountryCodeSchema, EntityTypeSchema, OrganizationCapabilitySchema, PublisherOwnershipTypeSchema } from "./common";
import { ORG_ROLES } from "./rbac";

export const OrgRoleSchema = z.enum(ORG_ROLES);

export const CreateOrganizationSchema = z.object({
  legalName: z.string().trim().min(2).max(180),
  displayName: z.string().trim().min(2).max(120),
  entityType: EntityTypeSchema,
  countryCode: CountryCodeSchema,
  capabilities: z
    .array(OrganizationCapabilitySchema)
    .min(1, "Select at least one capability (advertiser or publisher)")
    .max(2),
  publisherOwnershipType: PublisherOwnershipTypeSchema.optional(),
});
export type CreateOrganizationRequest = z.infer<typeof CreateOrganizationSchema>;

export const InviteMemberSchema = z.object({
  email: z.string().trim().email().max(255),
  role: OrgRoleSchema,
});
export type InviteMemberRequest = z.infer<typeof InviteMemberSchema>;

export const AcceptInvitationSchema = z.object({
  token: z.string().trim().min(16).max(256),
});
export type AcceptInvitationRequest = z.infer<typeof AcceptInvitationSchema>;

export const MembershipStatusSchema = z.enum(["invited", "active", "suspended", "removed"]);
export type MembershipStatus = z.infer<typeof MembershipStatusSchema>;

export const UpdateMemberSchema = z
  .object({
    role: OrgRoleSchema.optional(),
    status: z.enum(["active", "suspended", "removed"]).optional(),
  })
  .refine((v) => v.role !== undefined || v.status !== undefined, {
    message: "Provide at least role or status to update",
  });
export type UpdateMemberRequest = z.infer<typeof UpdateMemberSchema>;
