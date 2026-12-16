# 09 --- Roadmap, Acceptance Criteria, Risks and Launch Plan

**Product:** AARISE ONE Ads\
**Version:** 1.0\
**Status:** Proposed sequence; delivery estimates require team and cost
assessment

## 1. Delivery philosophy

Deliver a complete narrow network before expanding features. The first
release must connect a paying advertiser to an approved publisher,
deliver an ad, validate billable activity, calculate publisher earnings
and reconcile both sides.

Do not build RTB, advanced AI optimization or international settlement
complexity before the direct network is operational.

## 2. Phase 0 --- Discovery and specification

Deliverables: - approved PRD and FRD - country/payment/payout
feasibility matrix - legal and tax workstream - architecture diagrams
and ADRs - threat model - detailed data model/ERD - OpenAPI and event
schemas - SDK contract - UX flows and wireframes - cost and capacity
model - project estimates

Exit gate: product, architecture, security, finance and legal
stakeholders approve the baseline.

## 3. Phase 1 --- Core network foundation

Scope: - identity and organizations - advertiser and publisher
workspaces - organization roles - advertiser/publisher verification
workflow - website property verification - inventory and ad units -
campaign and creative management - moderation queues - admin console -
policy catalogue - audit logs

Exit gate: - advertiser can submit a campaign - publisher can register
and verify a website - staff can review and approve both - tenant
isolation and permission tests pass

## 4. Phase 2 --- Ad delivery MVP

Scope: - ad decision service - campaign eligibility and rules-based
selection - banner/text/native creative support - JavaScript SDK - IWin
publisher integration - external test publisher integration - test
mode - no-fill and fallback - campaign pause/kill switch - delivery
telemetry

Exit gate: - approved campaigns serve only to eligible placements -
unapproved campaigns/properties never serve - delivery latency and
failure behaviour pass tests - ads are not shown in prohibited IWin
experiences

## 5. Phase 3 --- Measurement and financial integrity

Scope: - event ingestion - signed measurement tokens - deduplication -
invalid traffic rules - CPC and CPM qualification - fixed placement
contract billing - advertiser prepaid wallet - budget reservation -
immutable ledger - publisher earnings calculation -
refunds/adjustments - finance reconciliation - advertiser/publisher
reporting

Exit gate: - every advertiser charge is traceable - every publisher
earning is traceable - ledger balances - duplicate events do not double
bill - budget limits and pause controls work - finance signs off on test
reconciliations

## 6. Phase 4 --- Controlled commercial pilot

Scope: - limited approved countries/currencies - small advertiser
cohort - small publisher cohort - IWin as first-party publisher -
selected external publishers - manual payout approval - staffed
moderation and support - fraud monitoring - incident runbooks -
commercial terms and policies

Exit gate: - legal/payment country approval - security review and
penetration test - restore test - operational staffing -
advertiser/publisher agreements - support and dispute workflows -
measured delivery performance - reconciled financial pilot

## 7. Phase 5 --- Network expansion

Potential scope: - more publisher categories and regions - publisher
self-service tools - enhanced targeting - more creative sizes -
automated payout corridors - advertiser agencies - improved forecasting
and pacing - mobile SDKs - video ads - conversion measurement

Each capability requires independent compliance, operational and quality
review.

## 8. Phase 6 --- Programmatic maturity

Only after network liquidity and controls mature: - auction module -
RTB/OpenRTB integration - deal IDs/private marketplace - demand/supply
partner integrations - ads.txt/app-ads.txt - sellers.json - supply-chain
object - advanced optimization - mediation - advanced attribution

## 9. MVP end-to-end acceptance checklist

### Advertiser

-   [ ] Can register and verify.
-   [ ] Can create organization and invite staff.
-   [ ] Can fund using approved payment route.
-   [ ] Can create CPC campaign.
-   [ ] Can create CPM campaign.
-   [ ] Can book fixed placement.
-   [ ] Can upload supported creative.
-   [ ] Can preview.
-   [ ] Can submit for moderation.
-   [ ] Can see approval reason/status.
-   [ ] Can launch when all conditions pass.
-   [ ] Can pause and review spend.
-   [ ] Can download reports/invoices.

### Publisher

-   [ ] Can register.
-   [ ] Can add website property.
-   [ ] Can prove domain ownership.
-   [ ] Can pass review.
-   [ ] Can create ad unit.
-   [ ] Can integrate SDK.
-   [ ] Can use test mode.
-   [ ] Can receive eligible production ads.
-   [ ] Can restrict categories/formats.
-   [ ] Can see event metrics and earnings.
-   [ ] Can request payout where supported.

### Network operations

-   [ ] Can review advertiser.
-   [ ] Can review publisher/property.
-   [ ] Can review destination and creative.
-   [ ] Can pause campaign/property.
-   [ ] Can investigate invalid traffic.
-   [ ] Can reconcile advertiser wallet.
-   [ ] Can reconcile publisher earnings.
-   [ ] Can approve and reconcile payout.
-   [ ] Can export audit and finance records.

### Engineering

-   [ ] Tenant isolation tests pass.
-   [ ] API contract tests pass.
-   [ ] SDK compatibility tests pass.
-   [ ] Load tests pass at approved pilot capacity.
-   [ ] Queue replay and dead-letter tests pass.
-   [ ] Duplicate event tests pass.
-   [ ] Payment webhook replay tests pass.
-   [ ] Backup restore test passes.
-   [ ] Monitoring and alerts work.
-   [ ] Incident runbooks exist.

## 10. Launch blockers

Do not launch if any of the following remain unresolved: - payment
provider does not support the intended merchant/country/currency flow -
publisher payout path is not legally/provider-approved - ledger cannot
reconcile - event deduplication is not reliable - unapproved ads can
serve - unapproved properties can receive production demand - emergency
campaign/property stop does not work - tenant isolation defect exists -
critical/high security findings remain unaddressed - privacy
notice/consent design is incomplete for enabled markets - no
support/complaint/fraud process exists - no backup/restore test - no
policy review of prohibited categories

## 11. Risk register

  -----------------------------------------------------------------------
  Risk                    Impact                  Mitigation
  ----------------------- ----------------------- -----------------------
  Global payment/payout   Critical                Market-by-market
  infeasibility                                   enablement and provider
                                                  validation

  Insufficient demand     High                    Recruit pilot
                                                  advertisers before
                                                  broad publisher
                                                  expansion

  Insufficient quality    High                    Curated publisher
  inventory                                       onboarding

  Invalid traffic         Critical                Validation, risk
                                                  monitoring, holds and
                                                  appeals

  Billing errors          Critical                Immutable ledger,
                                                  idempotency and
                                                  reconciliation

  Privacy violation       Critical                Data minimization,
                                                  legal review, consent
                                                  controls

  Malicious               High                    Scanning, review and
  creative/destination                            kill switch

  Ad latency              High                    Dedicated delivery
                                                  path, caching and load
                                                  testing

  Infrastructure cost     High                    Cost per request/event
                                                  and capacity controls

  Provider lock-in        Medium                  Payment, storage and
                                                  queue adapters

  SDK incompatibility     High                    Versioning,
                                                  compatibility tests and
                                                  staged rollout

  Operational overload    High                    Controlled pilot and
                                                  staffed moderation
  -----------------------------------------------------------------------

## 12. Project governance

Required roles (one person may hold multiple roles in a small team, but
financial approval separation should be preserved): - Product owner -
Technical lead/architect - Backend lead - Frontend/SDK lead - QA lead -
DevOps/SRE owner - Security/privacy owner - Finance operations owner -
Moderation/policy owner - Legal/tax adviser

## 13. Project status gates

Use explicit statuses: - proposed - under review - approved - in
development - in test - blocked - released - deprecated

A feature is not "complete" because code exists. It is complete only
when acceptance tests, monitoring, documentation, security and
operational ownership are in place.
