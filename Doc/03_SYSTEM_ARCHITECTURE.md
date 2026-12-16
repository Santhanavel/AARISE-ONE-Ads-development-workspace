# 03 --- System Architecture Specification

**Product:** AARISE ONE Ads\
**Version:** 1.0\
**Status:** Proposed logical architecture; deployment decisions require
workload validation.

## 1. Architecture objectives

-   Independent from IWin's academic business system and database.
-   Multi-tenant organization model.
-   Low-latency ad decision path.
-   Durable asynchronous event pipeline.
-   Auditable financial processing.
-   Horizontal scaling for delivery and event ingestion.
-   Provider-agnostic payments and storage interfaces.
-   Privacy-by-design and least-privilege access.
-   Incremental complexity: modular monolith for transactional
    management, separate services for hot paths when justified.

## 2. Recommended architectural style

Use a **modular monorepo with domain boundaries**, plus separately
deployable high-throughput components.

Do not begin with a large fleet of microservices. The initial platform
should have: - A management application/API with strict domain
modules. - A dedicated ad decision/delivery service. - A dedicated event
ingestion/processing pipeline. - A financial posting module with strong
transactional guarantees. - A reporting pipeline/read model.

Extract additional services only when scaling, team ownership, isolation
or reliability requires it.

## 3. Logical components

### 3.1 Client layer

-   Advertiser web portal.
-   Publisher web portal.
-   Network administration portal.
-   Public marketing/documentation site.
-   Web publisher SDK.
-   Later: Android and iOS SDKs.
-   IWin publisher integration.

### 3.2 Edge/API layer

Responsibilities: - TLS termination. - WAF and DDoS controls. - API
routing. - Authentication for management APIs. - Public SDK request
validation. - Rate limiting. - Request size limits. - Correlation IDs. -
Bot and abuse controls.

### 3.3 Identity and organization module

-   Users.
-   Organizations.
-   Memberships.
-   Roles and permissions.
-   MFA/session security.
-   Verification state.
-   Audit events.

### 3.4 Advertiser module

-   Advertiser profiles.
-   Campaigns and campaign versions.
-   Objectives.
-   Targeting.
-   Budgets and schedules.
-   Creative references.
-   Advertiser wallet view.

### 3.5 Publisher/inventory module

-   Publisher organizations.
-   Properties (websites/apps).
-   Ownership verification.
-   Placements/ad units.
-   Format and size compatibility.
-   Category restrictions.
-   Publisher revenue-share agreements.

### 3.6 Moderation module

-   Review queues.
-   Policy rules.
-   Creative review.
-   Destination scanning.
-   Account/property review.
-   Decisions, evidence and appeals.

### 3.7 Ad decision service

Hot path: 1. Validate request and publisher inventory. 2. Resolve
placement configuration. 3. Retrieve candidate campaigns from
indexed/cacheable data. 4. Filter by status, approval, funding,
schedule, targeting, format, frequency and policy. 5. Apply pacing and
priority. 6. Select candidate. 7. Return creative and delivery token. 8.
Emit delivery event asynchronously.

It must not synchronously call analytics, reporting or payment gateways.

### 3.8 Event pipeline

-   Event collection API.
-   Durable queue.
-   Schema validation.
-   Idempotency/deduplication.
-   Invalid traffic detection.
-   Event enrichment.
-   Analytics sink.
-   Billing qualification output.
-   Dead-letter handling and replay controls.

### 3.9 Finance module

-   Provider adapters.
-   Payment intents/orders.
-   Webhook inbox.
-   Wallet sub-ledgers.
-   Budget reservations.
-   Billing event postings.
-   Publisher earnings.
-   Payout orchestration.
-   Refunds/chargebacks.
-   Reconciliation.
-   Invoices/credit notes.

### 3.10 Reporting

-   Transactional source of truth remains PostgreSQL.
-   Event-level data stored in an analytics-appropriate store/object
    storage.
-   Aggregated read models serve dashboards.
-   Financial reports reconcile to ledger, not only event counts.
-   Reports show timezone, currency, attribution and freshness.

## 4. Proposed technology stack

  -----------------------------------------------------------------------
  Layer                   Recommendation          Notes
  ----------------------- ----------------------- -----------------------
  Language                TypeScript              Shared types/contracts;
                                                  strict mode

  Web framework           Next.js App Router      Portals and management
                                                  API initially

  UI                      React, Tailwind CSS,    Accessible component
                          Radix UI                system

  Backend modules         TypeScript service      Extract services only
                          modules                 when needed

  ORM                     Drizzle ORM             Migrations reviewed and
                                                  gated

  Primary database        PostgreSQL              Transactional source of
                                                  truth

  Cache/counters          Redis                   Cache, rate limits,
                                                  frequency/pacing
                                                  counters

  Queue/event broker      Managed durable queue   Choose after
                          or Kafka-compatible     throughput/cost review
                          service                 

  Object storage          S3-compatible object    Creative assets,
                          storage                 evidence, exports

  CDN/WAF                 Cloudflare or           Static creatives, SDK
                          equivalent              assets, edge protection

  Web SDK                 TypeScript, small       No secrets in client
                          browser bundle          

  Mobile SDK              Native Android/iOS      Separate platform
                          later                   release

  Observability           OpenTelemetry + Sentry  Traces, errors, metrics

  Deployment              Container-based managed Separate autoscaling
                          platform                for hot paths

  CI/CD                   GitHub Actions or       Tests, scans, staged
                          equivalent              deploy

  Secrets                 Managed secrets/KMS     Rotation and access
                                                  audit

  Analytics store         Select after            Columnar analytics
                          event-volume test       store or warehouse when
                                                  justified
  -----------------------------------------------------------------------

### Stack selection caveats

-   Do not assume Next.js route handlers are suitable for every
    high-volume ad-serving workload.
-   Do not put high-volume raw event rows indefinitely in the same
    transactional tables as campaigns and wallets.
-   Do not choose Kafka solely because it is popular; compare managed
    queues, throughput, replay, ordering, operational burden and cost.
-   Do not lock to a payment provider before country/currency and
    marketplace settlement feasibility is confirmed.
-   Do not expose database access to SDKs.

## 5. Suggested monorepo structure

``` text
aarise-one-ads/
  apps/
    web/                 # advertiser and publisher portal
    admin/               # network administration
    api/                 # management API
    ad-delivery/         # low-latency ad decision service
    event-ingest/        # event intake service
    event-worker/        # validation/enrichment/processing
    billing-worker/      # financial event posting and reconciliation
    reporting-worker/    # aggregation/read models
    docs/                # public API and SDK docs
  packages/
    contracts/           # API/event schemas
    auth/                # identity integration and permissions
    database/            # schema and migration tooling
    domain/              # domain types and business rules
    sdk-web/             # publisher JavaScript SDK
    creative/            # creative validation and rendering contracts
    payments/            # payment provider adapters
    observability/       # logging/tracing/metrics
    policy/              # policy engine and category catalogue
    testing/             # fixtures and test helpers
  infrastructure/
    environments/
    containers/
    monitoring/
    runbooks/
  docs/
    product/
    architecture/
    adr/
    security/
```

Repository boundaries may change after team-size and deployment
analysis.

## 6. Domain boundaries and ownership

  -----------------------------------------------------------------------
  Domain                  Owns                    Must not own
  ----------------------- ----------------------- -----------------------
  Identity                Users, sessions,        Campaign billing
                          memberships             

  Advertiser              Campaigns, creatives,   Publisher payout
                          targeting               execution

  Publisher               Properties, placements, Advertiser wallet
                          restrictions            

  Delivery                Eligibility decisions   Financial ledger truth
                          and delivery tokens     

  Events                  Measurement and         Campaign authoring
                          validation state        

  Finance                 Wallets, reservations,  Raw ad selection
                          charges, earnings,      
                          payouts                 

  Reporting               Aggregated read models  Financial source of
                                                  truth

  Governance              Policy decisions and    Unreviewed direct
                          audit                   database edits
  -----------------------------------------------------------------------

## 7. Key architecture flows

### 7.1 Campaign publish flow

Advertiser API → campaign draft/version → creative upload/storage →
moderation queue → decision → approval state → funding reservation →
schedule index/cache → delivery eligibility.

### 7.2 Ad request flow

Publisher SDK → edge/WAF → ad delivery → placement lookup/cache →
candidate retrieval → eligibility/selection → creative response + signed
delivery token → asynchronous event.

### 7.3 Event flow

SDK event → event ingest → schema/auth checks → durable queue →
dedupe/validation/fraud → analytics and qualified billing event →
finance posting.

### 7.4 Payment funding flow

Advertiser initiates funding → payment provider order/intent → verified
webhook → payment reconciliation → wallet ledger credit → available
balance.

Never credit the wallet based only on a browser redirect or client-side
success message.

### 7.5 Publisher payout flow

Finalized earnings → payout eligibility → approval/risk checks →
provider payout instruction → webhook/status polling → bank/provider
reconciliation → paid ledger posting.

## 8. Data consistency strategy

-   PostgreSQL transactions for wallet, reservations, ledger and
    campaign state.
-   Transactional outbox for reliable publication of domain events.
-   Idempotent consumers for every queue worker.
-   Cache invalidation/versioning for campaign and placement changes.
-   Explicit propagation windows for pause/stop actions.
-   Eventual consistency for analytics dashboards.
-   Strong consistency for financial balances and ledger postings.
-   Reconciliation jobs for provider, event, advertiser and publisher
    totals.

## 9. Multi-tenancy

Use organization IDs on tenant-owned records. Enforce authorization in
application services and, where practical, PostgreSQL row-level security
as defence in depth.

Requirements: - No cross-organization reads/writes. - Tenant-scoped
object storage paths and signed URLs. - Tenant-scoped exports. -
Tenant-scoped audit trails. - Automated isolation tests. - Staff access
via explicit privileged workflow. - Separate advertiser and publisher
financial sub-ledgers.

## 10. Scalability model

Scale independently: - Web portal/API based on user activity. - Ad
delivery based on ad requests per second. - Event ingestion based on
event throughput. - Event workers based on queue lag. - Billing workers
based on qualified billable events. - Reporting workers based on
aggregation load.

Capacity planning inputs: - Average/peak ad requests per second. -
Events per ad request. - Active campaigns and targeting complexity. -
Cache hit ratio. - Creative bandwidth and CDN cache hit ratio. -
Publisher count and request distribution. - Event retention period. -
Financial postings per second. - Report query concurrency.

Load tests must model burst traffic and skewed publishers, not only
uniform traffic.

## 11. Availability and failure behaviour

-   If analytics is unavailable, ad serving should continue where safe
    and events should queue.
-   If finance posting is delayed, qualified events must remain durable
    and campaign budget controls must prevent uncontrolled spend.
-   If campaign cache is stale, emergency pause/revocation must
    propagate within a defined maximum window.
-   If a publisher is suspended, delivery must stop.
-   If the queue is unavailable, event intake must fail safely or
    persist to a durable buffer; never acknowledge and silently drop.
-   If no eligible ad exists, return no-fill or configured house ad.
-   If payment provider is unavailable, do not mark funding successful.
-   If payout provider is unavailable, retain payable balance and retry
    safely.

## 12. Architecture decision records required

Create ADRs for: 1. Monorepo and service extraction boundaries. 2.
Hosting/cloud provider and regions. 3. PostgreSQL topology and read
replicas. 4. Queue/event broker. 5. Analytics storage and retention. 6.
Redis topology and counter semantics. 7. Payment gateway and payout
providers by corridor. 8. Authentication provider and organization
model. 9. CDN/WAF and creative delivery. 10. Ad selection
scoring/pacing. 11. Consent and privacy signal design. 12. SDK format
and versioning. 13. ads.txt/app-ads.txt and sellers.json roadmap. 14.
Disaster recovery RPO/RTO. 15. Currency and accounting policy.

## 13. Architecture exit criteria

Architecture is ready for implementation only when: -
Context/container/deployment diagrams are approved. - Data ownership and
service boundaries are clear. - Critical flows have sequence diagrams. -
Failure modes are documented. - Security threat model is reviewed. -
Payment and payout feasibility is validated. - Capacity assumptions and
load-test plan exist. - Data retention and privacy design is approved. -
ADRs are recorded and owners assigned.
