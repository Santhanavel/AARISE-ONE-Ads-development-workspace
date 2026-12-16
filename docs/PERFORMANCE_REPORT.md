# Phase 8 — Performance & Scalability Report

**Date:** 2026-12-16  
**Status:** Passed with limitations (Local PGlite environment; multi-node PostgreSQL + Redis load test required before production)

---

## 1. Measured Local Benchmarks
- **Web SDK (`aarise.js`) Bundle Size:** **6.5 KB** minified (zero runtime dependencies, async queue, `AbortController` 3s timeout).
- **Test-Suite Execution (Vitest + PGlite):**
  - End-to-end Phase 4 12-step delivery + concurrency + house-ad test suite: `2094 ms` total (including DB setup).
  - End-to-end Phase 8 20-concurrent-CPC-click + 10-concurrent-reservation + 10-concurrent-refund stress test: `3581 ms` total.
- **HTTP Load Benchmark against `next start`:**
  - **Not measured with valid HTTP output** on this Windows host due to local `node.exe` child-process spawn restriction (`Access is denied` on sub-shell invocation).

---

## 2. Bottlenecks & Scaling Requirements for 10,000 Concurrent Users
We **do not** claim support for 10,000 concurrent advertising requests on the current single-node in-memory PGlite setup. Before production/high-scale pilot:
1. **Managed PostgreSQL 16+ with Connection Pooling (PgBouncer):** Required for concurrent transactional reservations and ledger postings.
2. **Redis Cluster:** Required to replace the single-node in-memory `DeliveryRateLimiter` and offload hot-path frequency/pacing counters.
3. **Separate Hot-Path Deployment:** Extract `POST /api/v1/delivery/requests` and `POST /api/v1/events/batch` behind a CDN/WAF and durable queue (SQS/BullMQ) as traffic scales.
4. **Staging Load Test:** Run k6/Artillery staged load tests (100 -> 1,000 -> 10,000 concurrent users) against staging PostgreSQL + Redis to measure actual p50/p95/p99 and RPS.
