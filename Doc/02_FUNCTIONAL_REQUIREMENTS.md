# 02 --- Functional Requirements Document (FRD)

**Product:** AARISE ONE Ads\
**Version:** 1.0\
**Status:** Proposed baseline

Requirement identifiers are intended for traceability in tickets and
test cases.

## 1. Identity, organizations and access

### FR-IAM-001 --- User registration

The system shall support email-based registration and verified contact
methods. Additional identity providers may be added later.

### FR-IAM-002 --- Organization creation

A user shall create or join an organization and choose the capabilities
it needs: advertiser, publisher or both.

### FR-IAM-003 --- Membership

A user may belong to multiple organizations. Membership status shall
include invited, active, suspended and removed.

### FR-IAM-004 --- Role-based access

Permissions shall be scoped to organization and role. Minimum roles:
owner, admin, manager, analyst, billing and read-only.

### FR-IAM-005 --- Privileged access

Staff and high-risk actions shall require MFA. Sensitive actions shall
be re-authenticated or approval-gated where appropriate.

### FR-IAM-006 --- Audit

Record sign-in/security events and privileged account changes. Do not
log passwords, secrets, payment credentials or unnecessary personal
data.

## 2. Advertiser onboarding

### FR-ADV-001 --- Advertiser profile

Capture legal/display name, entity type, country, address, website,
contact, industry/category and billing profile.

### FR-ADV-002 --- Verification

Support configurable individual/business checks, document review,
status, reviewer, reason and expiry/reverification.

### FR-ADV-003 --- Team management

Owners can invite, remove and assign roles to team members.

### FR-ADV-004 --- Account status

Support draft, pending verification, verified, restricted, suspended and
closed states with reason history.

### FR-ADV-005 --- Advertiser dashboard

Display spend, budget, campaign status, impressions, valid clicks, CTR
and billing summaries with clear data freshness.

## 3. Publisher onboarding

### FR-PUB-001 --- Publisher profile

Capture owner/entity details, country, property portfolio, category,
traffic estimates, support contact and payout profile.

### FR-PUB-002 --- Property registration

Support website domains and mobile applications as distinct property
types.

### FR-PUB-003 --- Ownership verification

Website verification may use DNS TXT, HTML file or meta tag. App
verification must use a documented package/store/developer evidence
process. Do not treat a submitted URL alone as proof of ownership.

### FR-PUB-004 --- Property review

Review content quality, ownership, traffic source, policy suitability
and technical readiness.

### FR-PUB-005 --- Property status

Support draft, submitted, verification pending, under review, approved,
restricted, suspended and rejected.

### FR-PUB-006 --- Publisher dashboard

Show ad requests, responses, fill rate, impressions, valid clicks,
estimated earnings, finalized earnings and payout state.

### FR-PUB-007 --- Publisher controls

Publisher can block categories, formats and advertisers where the
platform supports reliable enforcement.

## 4. Inventory and ad units

### FR-INV-001 --- Inventory hierarchy

Support organization → property → placement/ad unit. Placement metadata
includes name, format, size, location, platform and category.

### FR-INV-002 --- Placement approval

New or materially changed placements may require review before
production serving.

### FR-INV-003 --- Format compatibility

The ad server shall return only creatives compatible with the requested
placement and device.

### FR-INV-004 --- Publisher restrictions

Placement and property-level restrictions must be applied before
campaign selection.

### FR-INV-005 --- Test mode

Provide non-billable test requests and clearly marked test creatives.
Test events must never enter production billing.

## 5. Campaign management

### FR-CAM-001 --- Campaign creation

Advertiser can create a draft campaign with objective, name, dates,
budget, pricing model, targeting and inventory scope.

### FR-CAM-002 --- Campaign objective

Initial objectives: awareness, traffic and promotion. Objectives must
not imply guaranteed results.

### FR-CAM-003 --- Pricing

Support CPC, CPM and fixed placement with explicit pricing unit,
currency, budget and billing definition.

### FR-CAM-004 --- Budget

Support total campaign budget and optional daily budget. Prevent
delivery beyond authorized budget, allowing only documented
rounding/late-event tolerances.

### FR-CAM-005 --- Schedule

Support timezone-aware start/end dates and optional dayparting. Store
canonical timestamps in UTC and retain the advertiser's display
timezone.

### FR-CAM-006 --- Targeting

Support country/region, language, device, platform, property category,
contextual category and placement targeting according to enabled market
capabilities.

### FR-CAM-007 --- Frequency cap

Where a lawful, privacy-safe identifier is available, apply configurable
frequency limits. Provide contextual/no-cookie fallback where not
available.

### FR-CAM-008 --- Campaign lifecycle

Campaign workflow shall include draft, submitted, under review, changes
required, approved, payment pending, funded, scheduled, active, paused,
completed, rejected, cancelled and removed as applicable.

### FR-CAM-009 --- Independent state dimensions

Approval, funding, schedule, delivery and account eligibility shall not
be collapsed into one status field.

### FR-CAM-010 --- Pause/resume

Authorized advertisers and staff may pause/resume subject to balance,
policy and schedule conditions. State changes must be auditable.

### FR-CAM-011 --- Duplicate

Advertiser can duplicate a campaign into a new draft; approval and
payment status must not be copied as approved/funded.

## 6. Creative management and moderation

### FR-CRT-001 --- Creative formats

MVP supports image/banner, native and text. Sponsored listings are
supported as curated structured creatives.

### FR-CRT-002 --- Asset validation

Validate MIME type, extension, dimensions, file size, malware and safe
image processing. Do not trust browser-supplied MIME alone.

### FR-CRT-003 --- Creative versioning

Every edit creates a new version. An approved version becomes immutable
for delivery; changes require review.

### FR-CRT-004 --- Destination validation

Check HTTPS where appropriate, redirect chain, availability, domain
consistency, malicious reputation and content match. Human review
remains available.

### FR-CRT-005 --- Preview

Advertiser can preview each supported placement/device combination
before submission.

### FR-CRT-006 --- Moderation

Reviewer can approve, reject or request changes with reason codes and
notes.

### FR-CRT-007 --- Policy enforcement

Prohibited categories and claims must be blocked or escalated under
policy rules.

## 7. Ad delivery

### FR-DEL-001 --- Request validation

Validate publisher, property, placement, format, origin/app identity,
request shape and rate limits.

### FR-DEL-002 --- Eligibility

Only campaigns with eligible advertiser, approved creative, approved
inventory, valid funding, schedule and targeting may compete.

### FR-DEL-003 --- Selection

MVP selection shall be deterministic/rules-based with configurable
priority and pacing. Architecture shall allow a later auction module.

### FR-DEL-004 --- Response

Return a signed/opaque delivery identifier, creative payload,
destination, format data and measurement instructions. Never expose
private advertiser or financial data.

### FR-DEL-005 --- No-fill

Return a defined no-fill response and reason category without leaking
sensitive campaign data.

### FR-DEL-006 --- Fallback

Support publisher-controlled fallback or house ad where configured.
House ads must be identified separately and not billed.

### FR-DEL-007 --- Latency

Ad decision service shall meet agreed latency objectives under load
testing and degrade safely when dependencies fail.

### FR-DEL-008 --- Frequency and pacing

Apply caps and pacing using a cache/atomic counter strategy with
documented consistency and failure behaviour.

## 8. Event tracking and analytics

### FR-EVT-001 --- Event types

Support request, response, render, impression, viewable impression where
supported, click, conversion and invalidation/adjustment events.

### FR-EVT-002 --- Event identity

Every event must have a unique event ID, delivery ID,
publisher/property/placement identifiers, campaign/creative identifiers
where applicable, event time, schema version and integrity metadata.

### FR-EVT-003 --- Idempotency

Duplicate events must not create duplicate billing or earnings.

### FR-EVT-004 --- Validation

Validate signature/token, event sequence, placement, timing, rate,
deduplication, suspicious patterns and eligibility.

### FR-EVT-005 --- Billing qualification

Only explicitly qualified billable events may create financial postings.

### FR-EVT-006 --- Reporting

Provide aggregated reports by campaign, creative, property, placement,
date, country, device and other permitted dimensions.

### FR-EVT-007 --- Freshness

Show report update time and distinguish provisional from finalized
metrics.

## 9. Billing and financial operations

### FR-FIN-001 --- Advertiser wallet

Support available, reserved and restricted balances with immutable
ledger movements.

### FR-FIN-002 --- Funding

Integrate a payment provider through a provider abstraction. Verify
webhook signatures and reconcile provider settlement reports.

### FR-FIN-003 --- Reservation

Reserve budget before campaign delivery. Release unused reservation on
completion/cancellation according to policy.

### FR-FIN-004 --- CPC charging

Create advertiser debit only from accepted valid billable click events.

### FR-FIN-005 --- CPM charging

Accumulate valid billable impressions and apply documented per-thousand
rounding rules.

### FR-FIN-006 --- Fixed placement

Create a contract/order record for agreed property, placement, period,
price, cancellation and make-good conditions.

### FR-FIN-007 --- Publisher earnings

Calculate publisher share from finalized eligible revenue according to
effective-dated revenue-share agreements.

### FR-FIN-008 --- Payout

Support payout request, eligibility checks, approval, provider
instruction, status tracking and reconciliation.

### FR-FIN-009 --- Refunds and disputes

Support full/partial refunds, chargebacks, invalid traffic credits and
manual adjustments with reason, approval and audit trail.

### FR-FIN-010 --- Currency

Every financial record shall carry currency. No implicit cross-currency
arithmetic. FX conversion requires rate source, timestamp, rate and
accounting treatment.

### FR-FIN-011 --- Invoicing/tax

Generate compliant invoices/credit notes only after jurisdiction and
entity requirements are approved.

## 10. Network administration

### FR-ADM-001 --- Dashboard

Show network activity, revenue, inventory, campaigns, delivery health,
risk and finance exceptions.

### FR-ADM-002 --- Review queues

Separate advertiser, publisher/property, campaign and creative queues.

### FR-ADM-003 --- Decision history

Record actor, timestamp, decision, reason, evidence and affected
version.

### FR-ADM-004 --- Emergency controls

Allow authorized staff to pause a campaign, advertiser, publisher,
property or placement immediately.

### FR-ADM-005 --- Pricing and revenue share

Support effective-dated global and negotiated agreements with approval
and audit history.

### FR-ADM-006 --- Finance console

Support reconciliation, refunds, payout approvals, ledger investigation
and exports with separation of duties.

### FR-ADM-007 --- Fraud console

Display flags, evidence, event samples, account relationships and action
history. Automated scores must not be the sole basis for irreversible
financial action without policy-defined review.

## 11. Support and complaints

-   Users can submit support tickets.
-   Audience members can report an ad.
-   Publishers can dispute traffic adjustments.
-   Advertisers can dispute charges.
-   Every ticket has category, priority, status, owner, evidence and
    resolution.
-   Escalation and SLA policies are configurable.
-   Staff access to personal/financial information is logged.

## 12. Notifications

Support in-app and email notifications for: - Verification results. -
Campaign submission/approval/rejection/change request. - Low budget and
campaign exhaustion. - Campaign start/end/pause. - Publisher property
review. - Policy warnings. - Payout status. - Security events. - Support
ticket updates.

Notification delivery must be retryable and idempotent.

## 13. Functional acceptance scenarios

1.  Verified advertiser funds a wallet and launches an approved CPC
    campaign.
2.  Verified publisher integrates test SDK and receives a test creative.
3.  Production publisher receives only eligible approved creative.
4.  Duplicate click event is ingested twice but billed once or not at
    all according to dedupe rules.
5.  Campaign reaches budget cap and stops serving within the documented
    tolerance.
6.  Campaign is paused by admin and no new delivery occurs after
    propagation window.
7.  Publisher earnings reconcile to advertiser billable activity and
    revenue-share agreement.
8.  Refund creates compensating ledger entries, not mutation of prior
    entries.
9.  Unapproved property cannot request production ads.
10. IWin integration receives ads without exposing student/exam records
    to the ad network.
