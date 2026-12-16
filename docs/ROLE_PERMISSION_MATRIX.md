# AARISE ONE Ads — Role & Permission Matrix

## 1. Platform Staff Roles (MFA Required Server-Side)

| Role | Scope | Key Permissions |
|---|---|---|
| `super_admin` | Platform-wide | Full audit read, org suspension/reactivation, moderation, finance, kill switches |
| `platform_admin` | Platform-wide | Org management, moderation, kill switches |
| `advertiser_moderator` | Moderation | Approve/reject advertiser profiles, campaigns, creatives |
| `publisher_moderator` | Moderation | Approve/reject publisher profiles, properties, ad units |
| `finance_admin` / `finance_approver` | Finance | Ledger overview, refunds, reconciliation, payout approvals (separation of duties) |
| `fraud_analyst` | Operations | IVT case investigation and classification |
| `support_agent` | Support | Ticket management and responses |
| `auditor` | Read-only | Audit logs, analytics, overview read |

## 2. Organization Membership Roles (Tenant-Scoped)

- `owner`: Full organization management (`org:members:manage`, advertiser/publisher capabilities).
- `admin`: Manage campaigns/properties/ad units/creatives/team.
- `campaign_manager`: Manage advertiser campaigns and creatives.
- `publisher_manager`: Manage publisher properties, ad units, and SDK integration.
- `finance_viewer` / `analyst`: Read-only wallet, transactions, and analytics (`advertiser:reports:read`, `publisher:reports:read`).

All permissions are enforced server-side via `requireOrgPermission` and `requireStaffPermission` (`packages/auth/src/rbac.ts`).
