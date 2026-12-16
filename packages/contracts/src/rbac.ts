export const PERMISSIONS = {
  // Organization & Membership
  ORG_READ: "org:read",
  ORG_UPDATE: "org:update",
  ORG_MEMBERS_INVITE: "org:members:invite",
  ORG_MEMBERS_MANAGE: "org:members:manage",
  ORG_AUDIT_READ: "org:audit:read",

  // Advertiser Workspace
  ADVERTISER_PROFILE_MANAGE: "advertiser:profile:manage",
  ADVERTISER_CAMPAIGN_MANAGE: "advertiser:campaign:manage",
  ADVERTISER_CREATIVE_MANAGE: "advertiser:creative:manage",
  ADVERTISER_BILLING_MANAGE: "advertiser:billing:manage",
  ADVERTISER_REPORTS_READ: "advertiser:reports:read",

  // Publisher Workspace
  PUBLISHER_PROFILE_MANAGE: "publisher:profile:manage",
  PUBLISHER_PROPERTY_MANAGE: "publisher:property:manage",
  PUBLISHER_PLACEMENT_MANAGE: "publisher:placement:manage",
  PUBLISHER_PAYOUT_MANAGE: "publisher:payout:manage",
  PUBLISHER_REPORTS_READ: "publisher:reports:read",

  // Network Staff (Admin)
  ADMIN_REVIEW_ADVERTISER: "admin:review:advertiser",
  ADMIN_REVIEW_PUBLISHER: "admin:review:publisher",
  ADMIN_REVIEW_CAMPAIGN: "admin:review:campaign",
  ADMIN_FINANCE_OPERATE: "admin:finance:operate",
  ADMIN_PAYOUT_APPROVE: "admin:payout:approve",
  ADMIN_FRAUD_INVESTIGATE: "admin:fraud:investigate",
  ADMIN_SUPPORT_OPERATE: "admin:support:operate",
  ADMIN_AUDIT_READ: "admin:audit:read",
  ADMIN_SYSTEM_MANAGE: "admin:system:manage",
} as const;

export type Permission = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

export const ORG_ROLES = [
  "owner",
  "administrator",
  "campaign_manager",
  "billing_manager",
  "property_manager",
  "finance_manager",
  "analyst",
] as const;

export type OrgRole = (typeof ORG_ROLES)[number];

export const STAFF_ROLES = [
  "super_admin",
  "advertiser_reviewer",
  "publisher_reviewer",
  "moderator",
  "finance_operator",
  "payout_approver",
  "fraud_analyst",
  "support_operator",
  "auditor",
] as const;

export type StaffRole = (typeof STAFF_ROLES)[number];

export const ORG_ROLE_PERMISSIONS: Record<OrgRole, readonly Permission[]> = {
  owner: [
    PERMISSIONS.ORG_READ,
    PERMISSIONS.ORG_UPDATE,
    PERMISSIONS.ORG_MEMBERS_INVITE,
    PERMISSIONS.ORG_MEMBERS_MANAGE,
    PERMISSIONS.ORG_AUDIT_READ,
    PERMISSIONS.ADVERTISER_PROFILE_MANAGE,
    PERMISSIONS.ADVERTISER_CAMPAIGN_MANAGE,
    PERMISSIONS.ADVERTISER_CREATIVE_MANAGE,
    PERMISSIONS.ADVERTISER_BILLING_MANAGE,
    PERMISSIONS.ADVERTISER_REPORTS_READ,
    PERMISSIONS.PUBLISHER_PROFILE_MANAGE,
    PERMISSIONS.PUBLISHER_PROPERTY_MANAGE,
    PERMISSIONS.PUBLISHER_PLACEMENT_MANAGE,
    PERMISSIONS.PUBLISHER_PAYOUT_MANAGE,
    PERMISSIONS.PUBLISHER_REPORTS_READ,
  ],
  administrator: [
    PERMISSIONS.ORG_READ,
    PERMISSIONS.ORG_UPDATE,
    PERMISSIONS.ORG_MEMBERS_INVITE,
    PERMISSIONS.ORG_MEMBERS_MANAGE,
    PERMISSIONS.ORG_AUDIT_READ,
    PERMISSIONS.ADVERTISER_PROFILE_MANAGE,
    PERMISSIONS.ADVERTISER_CAMPAIGN_MANAGE,
    PERMISSIONS.ADVERTISER_CREATIVE_MANAGE,
    PERMISSIONS.ADVERTISER_REPORTS_READ,
    PERMISSIONS.PUBLISHER_PROFILE_MANAGE,
    PERMISSIONS.PUBLISHER_PROPERTY_MANAGE,
    PERMISSIONS.PUBLISHER_PLACEMENT_MANAGE,
    PERMISSIONS.PUBLISHER_REPORTS_READ,
  ],
  campaign_manager: [
    PERMISSIONS.ORG_READ,
    PERMISSIONS.ADVERTISER_CAMPAIGN_MANAGE,
    PERMISSIONS.ADVERTISER_CREATIVE_MANAGE,
    PERMISSIONS.ADVERTISER_REPORTS_READ,
  ],
  billing_manager: [
    PERMISSIONS.ORG_READ,
    PERMISSIONS.ADVERTISER_BILLING_MANAGE,
    PERMISSIONS.ADVERTISER_REPORTS_READ,
  ],
  property_manager: [
    PERMISSIONS.ORG_READ,
    PERMISSIONS.PUBLISHER_PROPERTY_MANAGE,
    PERMISSIONS.PUBLISHER_PLACEMENT_MANAGE,
    PERMISSIONS.PUBLISHER_REPORTS_READ,
  ],
  finance_manager: [
    PERMISSIONS.ORG_READ,
    PERMISSIONS.PUBLISHER_PAYOUT_MANAGE,
    PERMISSIONS.PUBLISHER_REPORTS_READ,
  ],
  analyst: [
    PERMISSIONS.ORG_READ,
    PERMISSIONS.ADVERTISER_REPORTS_READ,
    PERMISSIONS.PUBLISHER_REPORTS_READ,
  ],
};

// Separation of duties enforced across staff roles:
// - finance_operator cannot approve payouts (payout_approver does)
// - moderator cannot operate finance or approve payouts
export const STAFF_ROLE_PERMISSIONS: Record<StaffRole, readonly Permission[]> = {
  super_admin: [
    PERMISSIONS.ADMIN_REVIEW_ADVERTISER,
    PERMISSIONS.ADMIN_REVIEW_PUBLISHER,
    PERMISSIONS.ADMIN_REVIEW_CAMPAIGN,
    PERMISSIONS.ADMIN_FRAUD_INVESTIGATE,
    PERMISSIONS.ADMIN_SUPPORT_OPERATE,
    PERMISSIONS.ADMIN_AUDIT_READ,
    PERMISSIONS.ADMIN_SYSTEM_MANAGE,
  ],
  advertiser_reviewer: [PERMISSIONS.ADMIN_REVIEW_ADVERTISER, PERMISSIONS.ADMIN_AUDIT_READ],
  publisher_reviewer: [PERMISSIONS.ADMIN_REVIEW_PUBLISHER, PERMISSIONS.ADMIN_AUDIT_READ],
  moderator: [PERMISSIONS.ADMIN_REVIEW_CAMPAIGN, PERMISSIONS.ADMIN_AUDIT_READ],
  finance_operator: [PERMISSIONS.ADMIN_FINANCE_OPERATE, PERMISSIONS.ADMIN_AUDIT_READ],
  payout_approver: [PERMISSIONS.ADMIN_PAYOUT_APPROVE, PERMISSIONS.ADMIN_AUDIT_READ],
  fraud_analyst: [PERMISSIONS.ADMIN_FRAUD_INVESTIGATE, PERMISSIONS.ADMIN_AUDIT_READ],
  support_operator: [PERMISSIONS.ADMIN_SUPPORT_OPERATE],
  auditor: [PERMISSIONS.ADMIN_AUDIT_READ],
};
