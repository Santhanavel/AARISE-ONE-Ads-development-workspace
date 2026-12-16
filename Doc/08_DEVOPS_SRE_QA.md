# 08 --- DevOps, SRE, Observability and Quality Engineering

**Product:** AARISE ONE Ads\
**Version:** 1.0\
**Status:** Engineering operating baseline

## 1. Environments

Minimum environments: - Local development. - Shared development. -
Automated test/CI. - Staging/pre-production. - Production.

Rules: - Separate credentials, payment accounts and storage. -
Production data must not be copied to lower environments without
approved masking. - Test ads and test billing must be clearly
segregated. - Production SDK keys must never be used in development. -
Staging should mirror production topology sufficiently for meaningful
tests.

## 2. Repository and code quality

-   TypeScript strict mode.
-   Shared API/event contracts.
-   Linting and formatting.
-   Static type checking.
-   Unit and integration tests.
-   Dependency lockfiles.
-   Code review required.
-   Protected main branch.
-   No direct production database edits.
-   Migration review and explicit approval.
-   Architecture decision records for material design changes.

## 3. CI/CD pipeline

On pull request: 1. Install reproducibly from lockfile. 2. Lint and
format check. 3. Type check. 4. Unit tests. 5. Integration tests with
disposable dependencies. 6. API/event contract tests. 7. Database
migration validation. 8. Dependency/license/security scan. 9. Secret
scan. 10. Build applications and SDK. 11. Publish test artifacts.

On release: 1. Deploy to staging. 2. Run smoke tests. 3. Run end-to-end
tests. 4. Run migration dry-run/review. 5. Require human approval. 6.
Deploy canary/limited traffic. 7. Monitor health and business metrics.
8. Expand rollout or rollback.

Financial schema and ledger migrations require special approval and
rollback/forward-fix plans.

## 4. Observability

Use OpenTelemetry-compatible traces, metrics and structured logs.

### Technical metrics

-   API latency/error rate.
-   Ad decision latency.
-   Requests per second.
-   No-fill rate.
-   Cache hit ratio.
-   Queue lag and oldest event age.
-   Event validation rejection rate.
-   Worker retries/dead letters.
-   Database connections and query latency.
-   Redis latency/errors.
-   CDN hit ratio.
-   SDK error rate.
-   Payment provider latency/error rate.

### Business metrics

-   Campaign active count.
-   Advertiser spend.
-   Publisher payable earnings.
-   Fill rate.
-   Valid impressions/clicks.
-   Invalid traffic flags.
-   Campaign budget exhaustion.
-   Payout backlog.
-   Reconciliation differences.

Never log secrets, full payment credentials or unnecessary personal
data.

## 5. SLOs and error budgets

Proposed initial targets (to validate): - Ad decision service
availability: 99.9%. - Management API availability: 99.5% initially,
improving with maturity. - P95 ad decision processing under 200 ms
within the service boundary at agreed load. - Event ingestion durable
acceptance objective defined after queue design. - Financial
reconciliation: 100% of posted entries balanced and explainable. -
Recovery point objective (RPO) and recovery time objective (RTO) to be
approved before production.

Define SLIs, measurement windows, exclusions and error-budget policy. Do
not claim targets until measured.

## 6. Backup and disaster recovery

-   Automated encrypted database backups.
-   Point-in-time recovery where supported.
-   Cross-region backup strategy based on data residency rules.
-   Object storage versioning/lifecycle.
-   Queue retention/replay strategy.
-   Infrastructure-as-code backup.
-   Key/secrets recovery process.
-   Quarterly restore exercises.
-   Documented RPO/RTO.
-   Financial ledger reconciliation after recovery.

## 7. Release and rollback

-   Feature flags for new formats, countries and targeting.
-   Canary deployments for ad delivery.
-   SDK staged rollout and compatibility monitoring.
-   Fast campaign/property kill switches.
-   Cache purge/invalidation process.
-   Database changes should use expand/migrate/contract where possible.
-   Do not roll back financial data by deleting postings; use
    compensating transactions.
-   Maintain previous SDK version compatibility during rollout.

## 8. Testing strategy

### Unit tests

-   eligibility rules
-   pricing calculations
-   currency/rounding
-   budget reservation
-   ledger balancing
-   revenue-share calculations
-   targeting evaluation
-   permission checks
-   state transitions

### Integration tests

-   PostgreSQL transactions
-   Redis counters and expiry
-   queue delivery/retry
-   object storage upload
-   payment webhook verification
-   payout provider adapter
-   destination scanner
-   email notifications

### Contract tests

-   management APIs
-   delivery API
-   SDK event payloads
-   provider webhooks
-   event schema version compatibility

### End-to-end tests

-   advertiser onboarding to live campaign
-   publisher onboarding to first ad
-   CPC billing
-   CPM billing
-   fixed placement
-   campaign pause and budget exhaustion
-   publisher earnings and payout
-   refunds and chargebacks
-   moderation and complaints
-   tenant isolation

### Performance tests

-   ad requests/sec
-   event events/sec
-   burst and skew traffic
-   concurrent budget depletion
-   cache invalidation
-   queue backpressure
-   report query load
-   CDN creative delivery

### Security tests

-   tenant boundary
-   IDOR
-   auth bypass
-   privilege escalation
-   SSRF
-   XSS/CSRF
-   upload abuse
-   webhook replay
-   rate-limit bypass
-   secrets leakage

### SDK tests

-   common browsers
-   mobile web
-   slow networks
-   ad blockers
-   CSP
-   lazy loading
-   layout shifts
-   duplicate initialization
-   consent signals
-   accessibility

## 9. Operational runbooks

Required runbooks: - ad delivery degradation - no-fill spike - queue
lag/backlog - event loss suspicion - campaign overspend - incorrect
CPC/CPM calculation - payment webhook failure - payout provider outage -
suspected click fraud - malicious creative - publisher suspension -
database failover - Redis outage - CDN cache purge - key rotation - data
subject request - security incident

## 10. Support and operations

Define: - advertiser support process - publisher onboarding support -
policy appeal process - billing dispute workflow - payout inquiry
process - fraud investigation queue - moderation coverage hours -
incident escalation - status page and customer communications

## 11. Cost management

Track cost per: - million ad requests - million validated impressions -
million click events - GB creative delivery - active publisher
property - campaign report - payout transaction

Monitor database, queue, CDN, storage, logging and third-party scanning
costs. Use retention tiers and sampling only for non-financial
observability; never sample away required billing events.
