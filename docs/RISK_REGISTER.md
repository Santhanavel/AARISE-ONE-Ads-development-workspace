# AARISE ONE Ads — Risk Register

**Last Updated:** 2026-12-16

| ID | Risk | Category | Impact | Likelihood | Mitigation | Owner |
|---|---|---|---|---|---|---|
| **RISK-001** | **Financial ledger imbalance or double-billing** | Financial | Critical | Medium | Immutable double-entry ledger, integer minor-unit arithmetic, mandatory idempotency keys, DB transactions, automated reconciliation tests. | Finance / Backend |
| **RISK-002** | **Cross-tenant data leakage (IDOR)** | Security | Critical | Medium | Organization-scoped queries on all tenant tables, explicit RBAC middleware, automated cross-tenant isolation test suite. | Security / Backend |
| **RISK-003** | **IWin academic/student data leakage into Ads** | Privacy | Critical | Low | Separate database, strict DTO schema validation rejecting student/exam fields, `iwin-adapter` integration tests asserting zero PII/academic fields. | Architecture / IWin |
| **RISK-004** | **Ads appearing in prohibited IWin zones (mock tests, OMR, AI Tutor)** | Product / UX | Critical | Low | Explicit placement allowlist, route/context guard in `iwin-adapter`, instant kill-switch configuration without deployment. | Product / IWin |
| **RISK-005** | **Unapproved campaigns, creatives, or properties serving in production** | Policy / Brand | Critical | Medium | Independent state dimensions (approval, funding, schedule, active, emergency pause) enforced in 12-step delivery eligibility pipeline. | Delivery / Moderation |
| **RISK-006** | **Invalid traffic (IVT) / click flooding / bot traffic** | Fraud | Critical | High | Signed short-lived delivery tokens, event deduplication, velocity/rate limits, timing plausibility, risk scoring, human review console. | Fraud / Events |
| **RISK-007** | **Global payment/payout infeasibility** | Commercial / Legal | Critical | High | Market enablement matrix (all countries disabled by default), provider-agnostic payment/payout interfaces, sandbox-only until legal/KYC approval. | Legal / Finance |
| **RISK-008** | **Malicious creative or destination URL (XSS, SSRF, phishing)** | Security | High | Medium | No arbitrary HTML/JS creatives in MVP, MIME/magic-byte validation, safe DOM rendering in SDK, SSRF-safe destination scanner, human review. | Security / Moderation |
| **RISK-009** | **Ad decision latency degradation under load** | Performance | High | Medium | Hot path isolated from analytics/payment gateways, cacheable eligibility indexes, async event emission, load testing. | SRE / Delivery |
| **RISK-010** | **Local environment lacks Docker / PostgreSQL** | DevOps | Medium | High | Use standard PostgreSQL Drizzle schema (`pg-core`) with in-process PGlite for local/CI tests; zero vendor lock-in when deploying to managed Postgres. | DevOps |
