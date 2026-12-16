# 01 --- Product Requirements Document (PRD)

**Product:** AARISE ONE Ads\
**Version:** 1.0\
**Status:** Proposed baseline

## 1. Executive summary

AARISE ONE Ads is an independent advertising network that enables
advertisers to create and fund campaigns and enables approved publishers
to monetize websites and mobile applications. The platform owns the
campaign lifecycle, inventory catalogue, ad selection and delivery,
event measurement, billing, publisher revenue calculation, moderation,
fraud controls and reporting.

The first-party publisher is IWin. External publishers must be supported
using the same publisher onboarding and integration model.

## 2. Problem statement

Advertisers need a self-service way to reach relevant audiences across
digital properties. Publishers need a controlled way to monetize their
traffic without negotiating separately with every advertiser. The
network provides the marketplace operations, ad delivery, measurement
and financial settlement between them.

## 3. Goals

-   Provide independent advertiser and publisher experiences.
-   Support individual and business organizations.
-   Support web publishers at launch and design for mobile apps.
-   Support banner, text and native formats initially.
-   Support CPC, CPM and fixed-placement commercial models.
-   Provide campaign review and publisher/property approval.
-   Deliver relevant ads using contextual, geographic, language, device
    and inventory targeting.
-   Track requests, responses, renders, impressions, viewability where
    supported, clicks and conversions where configured.
-   Maintain auditable advertiser billing and publisher earnings.
-   Provide advertiser, publisher and network reporting.
-   Operate with privacy, fraud and policy controls from the beginning.
-   Allow future expansion to video, mobile SDKs, agencies, mediation
    and RTB.

## 4. Non-goals for first commercial release

-   Open real-time bidding (RTB) exchange.
-   Third-party demand-side platform (DSP) integrations.
-   Full programmatic marketplace.
-   Automated CPA/CPL billing unless conversion attribution is
    independently validated.
-   Behavioural profiling based on sensitive or inferred personal
    traits.
-   Cross-device identity graph.
-   Guaranteed conversion or ROI claims.
-   Rewarded/interstitial formats.
-   Unmoderated self-serve HTML/JavaScript creatives.
-   Global payouts until country-by-country legal and provider
    feasibility is approved.

## 5. User types and roles

### 5.1 Advertiser

An individual or organization that pays to promote products, services,
brands or content.

Capabilities: - Create organization and advertiser profile. - Complete
identity/business verification. - Invite team members. - Fund wallet or
pay for approved fixed campaigns. - Create campaigns and creatives. -
Select targeting and eligible inventory. - Submit for review. -
Pause/resume campaigns subject to rules. - View spend, delivery and
performance. - Download invoices and reports. - Raise billing disputes.

### 5.2 Publisher

An individual or organization that owns or operates a website or app and
makes approved ad placements available.

Capabilities: - Create publisher organization. - Register properties. -
Prove domain/app ownership. - Submit properties for review. - Create
placements/ad units. - Configure formats and content restrictions. -
Integrate SDK/tag. - View requests, responses, impressions, clicks, fill
rate and revenue. - Review invalid-traffic adjustments. - Request
eligible payouts. - Manage users and access.

### 5.3 Network staff

Roles include platform administrator, advertiser reviewer, publisher
reviewer, campaign moderator, finance operator, fraud analyst, support
operator and read-only auditor. Duties must be separated where financial
risk exists.

### 5.4 Audience member

A person using a publisher website/app. Audience members are not
required to create an AARISE ONE account to see contextual ads. Privacy
controls and disclosures must be provided where required.

## 6. Organization and account model

One user identity may belong to multiple organizations. An organization
may have advertiser capabilities, publisher capabilities or both.
Advertiser and publisher workspaces, permissions, balances, contractual
status and financial ledgers remain logically separate.

Do not use a single global `account_type` field to represent a user's
complete capabilities. Use organization memberships and role
assignments.

## 7. Supported markets and launch constraints

The product ambition is global. Actual availability must be controlled
by a market enablement matrix with at least: - Country/territory. -
Advertiser onboarding allowed. - Publisher onboarding allowed. -
Campaign delivery allowed. - Collection currencies and methods. -
Publisher payout currencies and methods. - Tax/invoice requirements. -
Identity/business verification requirements. - Restricted categories. -
Privacy/consent requirements. - Sanctions and prohibited-party
controls. - Provider coverage and settlement constraints.

A market is disabled by default until legal, finance, risk and provider
reviews are complete.

## 8. Commercial models

### 8.1 CPC

Advertiser is charged for a valid, billable click according to the
approved campaign price and billing definition.

### 8.2 CPM

Advertiser is charged per 1,000 valid billable impressions. Fractional
accumulation and rounding rules must be documented.

### 8.3 Fixed placement

Advertiser pays an agreed fee for a defined placement, property, format
and time period. Contract terms must specify delivery expectations,
cancellation, make-goods and refunds.

### 8.4 Future models

CPV, CPA and CPL require additional measurement and dispute controls and
are out of MVP scope.

## 9. Advertising formats

MVP: - Image/banner. - Native card. - Text ad. - Curated sponsored
listing.

Later: - Video. - Rewarded. - Interstitial only where publisher policy
and user experience allow. - App-install and conversion-oriented
formats.

Every format has a versioned specification: dimensions, file size, MIME
types, text limits, rendering behaviour, tracking, accessibility,
allowed destination and policy constraints.

## 10. Targeting

MVP targeting: - Country and approved region. - Language. - Device
class. - Web/app platform. - Publisher/property category. - Page/content
context. - Placement and format. - Campaign schedule. - Frequency caps
where privacy-safe and technically supported.

Future targeting: - Consented audience segments. - First-party
contextual cohorts. - Advanced geographic controls. - Conversion-based
optimization.

Prohibited: - Sensitive personal data or sensitive-trait inference. -
IWin exam answers, student readiness scores, private academic records or
individual performance. - Targeting children or age-sensitive groups
without an approved policy and lawful basis. - Use of personal data
without an approved purpose, legal basis, notice and required consent.

## 11. User journeys

### 11.1 Advertiser

Register → verify contact → create organization → complete business/KYC
checks as required → create campaign → select objective and inventory →
configure targeting/budget/schedule → upload creative → preview → submit
→ moderation → approval or changes required → fund/authorize campaign →
schedule → deliver → report → close/refund unused funds according to
terms.

### 11.2 Publisher

Register → create organization → add property → prove ownership → submit
property → policy/quality review → approval → create ad unit → configure
formats and restrictions → integrate SDK → test mode → production
activation → receive ads → monitor analytics → earnings validation →
payout eligibility → payout request/settlement.

### 11.3 Network moderator

Review advertiser, publisher, property, creative and landing page;
record decision and reason; request changes or approve; monitor
complaints and violations; pause/remove inventory or campaign; retain
immutable audit history.

## 12. Reporting requirements

Advertiser: - Spend, budget, remaining balance. - Requests, responses,
impressions, viewable impressions where measured. - Valid clicks, CTR,
CPC, CPM. - Campaign, creative, placement, publisher, country, device
and date breakdowns where permitted. - Conversion data only where
configured and attributable.

Publisher: - Requests, filled requests, fill rate. - Rendered and valid
impressions. - Viewability where supported. - Valid clicks. - Estimated,
pending, finalized and payable earnings. - RPM and placement
breakdown. - Invalid traffic adjustments.

Network: - Gross advertiser billings. - Publisher revenue share. -
Platform gross share. - Refunds, chargebacks and adjustments. - Net
revenue after defined costs. - Active advertisers/publishers. -
Inventory, fill, latency and error rates. - Invalid traffic
indicators. - Reconciliation status.

Definitions and timezone/currency conventions must be consistent and
visible.

## 13. User experience principles

-   Ads must be clearly labelled "Sponsored" or "Advertisement".
-   No deceptive close buttons or accidental-click patterns.
-   No auto-download or forced redirects.
-   No intrusive overlays on core learning/exam flows.
-   Destination must match the advertised offer and work in targeted
    locations.
-   Publishers control permitted formats and categories.
-   Advertisers see transparent pricing and billing definitions.
-   Publishers see transparent earnings and adjustments.
-   Dashboards distinguish estimated from finalized numbers.
-   Every moderation decision has a reason and appeal/support path.

## 14. Success metrics

Initial operational targets to validate in controlled testing: - 99%+
billing reconciliation in test and pilot; no unexplained ledger
imbalance. - 99.9% availability target for ad decision service after
production maturity. - P95 ad decision latency target below 200 ms
inside the service boundary under agreed load. - Zero acknowledged
financial events silently lost. - All advertiser charges traceable to
validated billing events or fixed-placement contracts. - All publisher
earnings traceable to finalized revenue calculations. - 100% of
production campaigns have recorded approval state. - 100% of active
publishers have verified ownership and approved properties. - Measured
invalid-traffic investigation and adjustment workflow.

Commercial KPIs: - Active advertisers and publishers. - Campaign repeat
rate. - Publisher retention. - Fill rate. - Effective CPM/RPM. -
Advertiser spend retention. - Gross platform share and contribution
margin. - Support and dispute rates.

## 15. Product policy requirements

-   Prohibited/restricted category catalogue.
-   Misleading claims and fake testimonials prohibited.
-   Destination review required.
-   Malicious URLs and unsafe downloads prohibited.
-   Advertiser identity and payment risk checks.
-   Publisher content and traffic quality checks.
-   User reporting mechanism.
-   Campaign pause/removal capability.
-   Documented appeals and dispute workflow.
-   Country-specific policy overlays.

## 16. Dependencies

-   Payment provider approval and merchant onboarding.
-   Payout provider and country coverage.
-   Legal review of operating entity and markets.
-   Tax and invoicing design.
-   Privacy notices and consent mechanisms.
-   Ad creative moderation operations.
-   Customer support process.
-   Publisher acquisition and advertiser demand.
-   Hosting, CDN, event and analytics infrastructure.

## 17. Product acceptance

The product is not commercially ready merely because an ad can be
displayed. It must complete an end-to-end advertiser-to-publisher flow
with verified participants, approved creative, valid delivery
measurement, correct billing, publisher earnings, payout reconciliation,
policy enforcement and operational monitoring.
