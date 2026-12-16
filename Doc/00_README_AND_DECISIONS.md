# AARISE ONE Ads --- Project Planning Pack

**Document set:** Product, architecture, engineering and launch
planning\
**Version:** 1.0\
**Planning date:** 16 December 2026\
**Status:** Planning baseline --- not an implementation authorization

## 1. Purpose

This pack defines the proposed end-to-end plan for AARISE ONE Ads: an
independent advertising network connecting advertisers who buy campaigns
with publishers who monetize websites and applications. It is intended
to be the baseline for detailed design, estimation and implementation
planning.

The pack is deliberately more detailed than a concept note. It covers
product scope, user journeys, functional requirements, architecture,
data domains, APIs, ad delivery, tracking, billing, security, privacy,
fraud controls, operations, QA, launch gates and unresolved decisions.

## 2. Approved product direction

The following decisions were supplied by the product owner and are
treated as the planning baseline:

  -----------------------------------------------------------------------
  Decision                            Baseline
  ----------------------------------- -----------------------------------
  Initial market                      General advertising, not
                                      education-only

  Publisher support                   IWin and external publishers

  Billing                             CPC, CPM and fixed placement

  Product ambition                    Independent advertising network

  Brand                               AARISE ONE Ads

  Operating geography                 Global ambition from the first
                                      release

  Publisher payout geography          Global ambition from the first
                                      release

  Payment gateway                     Razorpay is the initial candidate

  Ad selection                        Hybrid direction: rules-based
                                      launch, auction-ready design

  Account model                       One login identity with separate
                                      advertiser/publisher organizations
                                      and workspaces
  -----------------------------------------------------------------------

**Important feasibility qualification:** Global launch and global
payouts are product ambitions, not confirmed payment capabilities.
Razorpay coverage, supported countries, currencies, cross-border
collections, marketplace/split settlement, tax treatment, FX, sanctions
screening and payout rails must be verified for the actual merchant
entity and jurisdictions before those capabilities are promised. The
system must be provider-agnostic and launch only in approved corridors.

## 3. Product definition

AARISE ONE Ads is a two-sided advertising network:

-   **Advertisers** create campaigns and pay to promote products,
    services, brands or content.
-   **Publishers** own or operate approved websites and applications and
    make ad inventory available.
-   **Audience members** view advertisements while using publisher
    properties.
-   **AARISE ONE Ads** reviews participants and campaigns, matches
    campaigns to inventory, serves ads, measures activity, bills
    advertisers and calculates publisher earnings.

IWin is intended to be the first-party publisher, but it must integrate
through the same publisher contract and ad-serving interface as external
publishers. It must not become a special-case dependency or share its
student/exam database with the ad network.

## 4. Reference product patterns

The design uses established concepts found in ad-serving systems,
without copying proprietary implementations:

-   Google Ad Manager's network setup guidance separates requirements
    gathering, inventory mapping, delivery validation and launch.
-   Its core concepts include ad units, ad tags, orders/line items,
    creatives, targeting and reporting.
-   AdMob mediation demonstrates the value of a mobile integration model
    that can route requests to multiple demand sources; this is a future
    extension, not an MVP dependency.
-   IAB Tech Lab ads.txt/app-ads.txt and sellers.json are relevant
    supply-chain transparency standards for later network maturity and
    publisher authorization.
-   Destination review should check that landing pages work, match the
    ad and provide a safe, useful user experience.

Official references are listed in `10_REFERENCES_AND_GLOSSARY.md`.

## 5. Scope principles

1.  Build a real network, not only an IWin advertising feature.
2.  Support multiple independent publishers from the first release.
3.  Design for web and mobile inventory, but do not force native mobile
    SDK delivery into the first commercial release unless resources and
    testing support it.
4.  Launch with direct campaigns and a rules-based selection engine.
5.  Keep the selection model auction-ready, but defer open RTB until
    there is sufficient demand, inventory, fraud maturity and
    operational capability.
6.  Use prepaid advertiser funding and an immutable financial ledger.
7.  Treat campaign approval, payment status, schedule status and
    delivery eligibility as separate dimensions.
8.  Never bill for raw requests or unvalidated events.
9.  Never expose IWin exam answers, private academic records, readiness
    scores or sensitive personal data to ad targeting.
10. No ads in active mock tests, OMR screens or intrusive AI Tutor
    answers.
11. Global ambition must be constrained by an explicit
    country/currency/payment/payout compliance matrix.
12. No production migration, payment launch, financial posting or public
    ad delivery without documented human approval.

## 6. What this pack contains

  -------------------------------------------------------------------------------
  File                                        Contents
  ------------------------------------------- -----------------------------------
  `01_PRODUCT_REQUIREMENTS.md`                Vision, users, business model,
                                              product scope, non-goals, KPIs

  `02_FUNCTIONAL_REQUIREMENTS.md`             Module-by-module functional
                                              requirements and workflows

  `03_SYSTEM_ARCHITECTURE.md`                 Logical architecture, deployment
                                              model, stack and service boundaries

  `04_DATA_MODEL_AND_LEDGER.md`               Data domains, entity catalogue,
                                              relationships and accounting
                                              invariants

  `05_API_AND_SDK_SPECIFICATION.md`           API groups, contracts, SDK
                                              behaviours, authentication and
                                              versioning

  `06_AD_DELIVERY_AND_MEASUREMENT.md`         Selection, serving, event
                                              lifecycle, measurement and billing
                                              qualification

  `07_SECURITY_PRIVACY_COMPLIANCE_FRAUD.md`   Security, privacy, policy, fraud
                                              and legal workstreams

  `08_DEVOPS_SRE_QA.md`                       Environments, CI/CD, observability,
                                              reliability, backup and test
                                              strategy

  `09_ROADMAP_ACCEPTANCE_AND_RISKS.md`        Phases, dependencies, acceptance
                                              criteria, launch gates and risks

  `10_REFERENCES_AND_GLOSSARY.md`             External references, terminology
                                              and open decisions
  -------------------------------------------------------------------------------

## 7. Approval status and change control

This pack is a planning baseline. It does not authorize code changes,
production infrastructure creation, payment gateway activation, legal
representations or database migrations.

Each later design should have: - Document owner. - Version and change
history. - Reviewer/approver. - Decision log. - Explicit assumptions. -
Security and privacy review. - Test and release criteria.

Any material change to financial rules, targeting, identity, privacy,
event billing, publisher earnings or country availability requires a
recorded decision and impact assessment.

## 8. Immediate next steps

1.  Review and approve the product requirements.
2.  Validate global commercial and payment feasibility.
3.  Confirm first-release countries, currencies and payout corridors.
4.  Approve the functional requirements and user journeys.
5.  Complete architecture decision records (ADRs).
6.  Produce detailed ERD, API schemas and SDK technical specifications.
7.  Estimate delivery, hosting, compliance and operational costs.
8.  Build a controlled MVP with IWin plus a small set of external test
    publishers.
