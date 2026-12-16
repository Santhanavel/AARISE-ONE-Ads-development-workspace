# 06 --- Ad Delivery, Selection, Measurement and Billing Qualification

**Product:** AARISE ONE Ads\
**Version:** 1.0\
**Status:** Core technical design baseline

## 1. Purpose

This document defines how a publisher requests an advertisement, how the
network chooses and returns a creative, how events are measured and
validated, and how valid activity becomes a billing input.

## 2. Core terms

-   **Ad request:** Publisher asks the network for an ad.
-   **Ad response:** Network returns a creative or no-fill.
-   **Render:** Client reports that it attempted to render the creative.
-   **Impression:** An event meeting the platform's published impression
    definition.
-   **Viewable impression:** An impression meeting the selected
    viewability measurement standard.
-   **Click:** User interaction with the ad.
-   **Valid click:** Click that passes the network's validation rules.
-   **Billable event:** Valid event that qualifies under the campaign's
    billing contract.
-   **Fill rate:** Filled eligible requests divided by eligible
    requests, using a documented denominator.
-   **CTR:** Valid clicks divided by valid impressions, multiplied by
    100.
-   **Publisher RPM:** Publisher earnings divided by valid impressions,
    multiplied by 1,000.

These definitions must be versioned and displayed in reporting/help
documentation.

## 3. Ad request contract

The request should include: - publisher ID - property ID - ad unit ID -
supported format(s) - SDK version - page/app category/context -
language - device class - coarse geography where permitted -
privacy/consent signals - request nonce - request timestamp

Do not require a persistent user identifier for contextual delivery.

## 4. Eligibility pipeline

An ad candidate must pass all checks: 1. Advertiser account is eligible.
2. Campaign is approved. 3. Creative version is approved. 4. Creative is
compatible with requested format and dimensions. 5. Campaign is within
schedule. 6. Campaign is funded and has available reserved budget. 7.
Publisher/property/placement is approved and active. 8. Publisher allows
the category/format. 9. Campaign targeting matches request context. 10.
Frequency/pacing constraints pass. 11. Country and policy restrictions
pass. 12. No emergency pause, risk block or invalidation applies.

## 5. Selection engine

### MVP

Rules-based selection with: - eligibility filters - fixed placement
commitments - campaign priority - delivery pacing - budget
availability - contextual/geographic match - frequency limits -
configurable tie-breakers

CPC and CPM campaigns use different charging units. Do not rank them by
raw bid values. Define a comparable expected-value model only after
pricing, risk, fill and publisher revenue rules are documented.

### Auction-ready design

Keep selection behind an interface so later modules can implement: -
first-price or other approved auction mechanics - bid
requests/responses - timeout handling - floor prices - auction logging -
deal IDs - buyer authorization - supply-chain transparency

OpenRTB should be evaluated only when the platform is ready for external
programmatic demand and supply.

## 6. Pacing and budget control

-   Daily and lifetime budgets are enforced.
-   Budget is reserved before campaign activation.
-   Delivery uses cached budget/pacing state with bounded overspend
    tolerance.
-   Financial settlement uses authoritative ledger postings.
-   Late events and concurrent delivery must be accounted for.
-   A campaign that exhausts budget stops serving after a documented
    propagation window.
-   Pause and emergency stop operations must invalidate cached
    eligibility promptly.
-   Fixed placement inventory is reserved against contractual
    time/placement commitments.

## 7. Frequency capping

Use privacy-safe, consent-aware mechanisms. If no permitted identifier
is available, do not attempt fingerprinting to recreate one. Define
fallback frequency behaviour and explain that caps may be approximate
across browsers/devices.

## 8. Measurement event lifecycle

Recommended event chain: 1. `ad_request` 2. `ad_response` or `no_fill`
3. `render_attempt` 4. `impression` 5. `viewable_impression` (if
supported) 6. `click` 7. `conversion` (optional, configured)

Each event must have: - event ID - delivery ID - type - timestamp -
received timestamp - schema version - publisher/property/placement IDs -
campaign/creative references where applicable - integrity token -
limited technical context

## 9. Event validation

Validation layers: - schema and field validation - signed token
validation - expiry and timestamp bounds - delivery ID existence -
publisher/property/placement active state - event sequence
plausibility - duplicate detection - rate and velocity checks - known
bot/data-centre indicators where lawful - suspicious click patterns -
impossible timing or repeated event patterns - campaign budget and
schedule eligibility

No single signal should automatically prove fraud. Use risk scoring,
rules and human review for material account-level actions.

## 10. Impression and click definitions

Publish a clear definition for each format: - What counts as rendered? -
What visibility/time threshold is required for viewability? - How are
refreshes handled? - How are duplicate callbacks handled? - How are
accidental/repeated clicks treated? - What is the attribution window? -
What are the invalid traffic exclusions? - What is the billing dispute
period?

For viewability, select and document a recognised measurement approach
before claiming viewable impression metrics. Do not label a basic render
callback as viewability.

## 11. Billing qualification

### CPC

A valid click qualifies only if: - delivery token is valid - campaign
was eligible at event time - click is not duplicate - event passes
invalid-traffic rules - click destination/redirect is valid - campaign
budget and contract allow billing

### CPM

A valid impression qualifies only if: - event meets the published
impression definition - it is unique under the defined dedupe policy -
campaign and placement were eligible - invalid traffic rules pass

Charge calculation: `charge = billable_impressions / 1000 × CPM_rate`

Define rounding, fractional accumulation and currency minor-unit
handling. Do not round every individual impression in a way that creates
systematic drift.

### Fixed placement

Billing is based on the signed placement agreement and defined service
period/delivery obligations, not a click/impression event unless the
contract explicitly adds such conditions.

## 12. Event-to-finance controls

-   Qualified billing event is immutable and traceable.
-   Finance posting is idempotent.
-   Event and ledger transaction have a durable reference.
-   Invalidated events create adjustment/reversal records.
-   Publisher share is calculated from effective agreement.
-   Advertiser debit and publisher credit reconcile.
-   Platform share is separately accounted.
-   Reports distinguish estimated from finalized amounts.
-   Late-arriving events follow a documented cutoff and adjustment
    policy.

## 13. Reporting definitions

CTR: `CTR (%) = valid clicks / valid impressions × 100`

Fill rate:
`Fill rate (%) = filled eligible ad requests / eligible ad requests × 100`

Publisher RPM:
`Publisher RPM = publisher earnings / valid impressions × 1000`

Advertiser average CPC:
`Average CPC = CPC campaign spend / valid billable clicks`

Effective CPM: `eCPM = spend / valid impressions × 1000`

ROI must not be claimed without conversion attribution:
`ROI (%) = (attributed revenue - ad spend) / ad spend × 100`

## 14. Failure handling

-   Queue unavailable: do not silently acknowledge and drop; durable
    buffering or fail closed.
-   Analytics store unavailable: queue events and continue safe
    delivery.
-   Finance worker unavailable: preserve qualified events and apply
    budget safeguards.
-   Stale campaign cache: emergency pause must propagate within defined
    maximum time.
-   SDK blocked: report unmeasured delivery separately; do not invent
    impressions.
-   No-fill: return stable response and reason category.
-   Malicious creative: immediate disable and cache purge.
-   Duplicate events: dedupe before billing.

## 15. Load and correctness tests

Test: - high request rate - burst traffic - one very large publisher -
many small publishers - concurrent budget depletion - campaign pause
during traffic - stale cache - duplicate/out-of-order/late events -
queue replay - finance worker retry - payment webhook replay - invalid
click floods - CDN cache miss storms - no-fill behaviour - regional
latency and provider outage

Correctness and financial reconciliation are release blockers, not
performance-only concerns.
