# AARISE ONE Ads — Super Admin Portal Specification

- **Base Route:** `/admin`
- **Portal Mode:** `portalMode="admin"` in `AppShell` (isolated administrative navigation).
- **Authorization:** Requires active staff role assignment (`staff_role_assignments`) and an MFA-verified session (`session.mfaVerifiedAt`).
- **Sections:**
  1. **Overview:** `/admin` (KPIs, markets, reconciliation status).
  2. **Organizations:** `/admin/organizations` & `/admin/organizations/[orgId]` (filterable by capability, `first_party`/`third_party`, verification status, account status; suspend/reactivate actions).
  3. **Advertising:** `/admin/advertisements` (tabs for All, Live, Under Approval, Rejected, Paused, Archived; independent status badges).
  4. **Publisher Network:** `/admin/publishers` (first-party & third-party publishers, properties, verification, ad unit counts, delivery/click stats).
  5. **Operations:** `/admin/activities` (delivery & event feed) and `/admin/analytics`.
  6. **Finance:** `/admin/finance` (wallets, ledger transactions, reconciliation runner).
  7. **Administration:** `/admin/moderation` (unified approval queue) and `/settings/security`.
