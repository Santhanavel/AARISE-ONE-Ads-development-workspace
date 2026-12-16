# 05 --- API and Publisher SDK Specification

**Product:** AARISE ONE Ads\
**Version:** 1.0\
**Status:** Contract design baseline; detailed OpenAPI/JSON Schema to
follow

## 1. API design principles

-   Version public APIs (`/v1`).
-   Use JSON over HTTPS for management APIs.
-   Use explicit request/response schemas.
-   Use consistent error format and correlation IDs.
-   Use idempotency keys for financial and retryable mutation endpoints.
-   Enforce organization-level authorization.
-   Apply pagination, filtering and rate limits.
-   Never expose private keys, wallet internals or other tenants' data.
-   Publish deprecation and SDK compatibility policy.
-   Generate OpenAPI documentation from source contracts where possible.

## 2. API groups

### 2.1 Identity and organization APIs

Illustrative endpoints: - `POST /v1/auth/register` -
`POST /v1/organizations` - `GET /v1/organizations` -
`POST /v1/organizations/{orgId}/members/invitations` -
`PATCH /v1/organizations/{orgId}/members/{memberId}` -
`GET /v1/organizations/{orgId}/permissions`

Authentication should use secure sessions/OIDC-compatible flows. Public
SDK requests must not use management user sessions.

### 2.2 Advertiser management APIs

-   `POST /v1/advertiser-profiles`
-   `GET /v1/advertiser-profiles/{id}`
-   `POST /v1/campaigns`
-   `GET /v1/campaigns`
-   `GET /v1/campaigns/{id}`
-   `PATCH /v1/campaigns/{id}` for draft-only or permitted fields
-   `POST /v1/campaigns/{id}/submit`
-   `POST /v1/campaigns/{id}/pause`
-   `POST /v1/campaigns/{id}/resume`
-   `POST /v1/campaigns/{id}/duplicate`
-   `POST /v1/creatives`
-   `POST /v1/creatives/{id}/submit`

### 2.3 Publisher management APIs

-   `POST /v1/publisher-profiles`
-   `POST /v1/properties`
-   `POST /v1/properties/{id}/verification`
-   `GET /v1/properties/{id}/verification`
-   `POST /v1/ad-units`
-   `PATCH /v1/ad-units/{id}`
-   `POST /v1/ad-units/{id}/test`
-   `GET /v1/publisher/earnings`
-   `GET /v1/publisher/payouts`

### 2.4 Ad delivery API

Illustrative endpoint: - `POST /v1/delivery/requests`

Request fields should include: - publisher/property/placement
identifiers - SDK version - format capabilities - page/app context
category - language - coarse location where lawful and available -
device class - privacy/consent signals - request nonce and timestamp

Response should include: - no-fill or selected creative - delivery ID -
signed measurement token - format payload - click-through destination or
controlled redirect reference - expiry - cache directives

Do not return sensitive advertiser data or campaign selection internals
that enable manipulation.

### 2.5 Event API

-   `POST /v1/events/batch`

Supported event types: - render - impression - viewable_impression where
supported - click - conversion where configured

Event payload includes: - event ID - event type - delivery ID - token -
SDK version - event timestamp - event schema version - limited technical
context

Server validates event eligibility and deduplicates before billing
qualification.

### 2.6 Finance APIs

-   `POST /v1/finance/funding-intents`
-   `GET /v1/finance/transactions`
-   `GET /v1/finance/wallet`
-   `GET /v1/finance/invoices`
-   `POST /v1/publisher/payout-requests`
-   `GET /v1/publisher/payouts/{id}`

Financial endpoints require idempotency keys, strong authorization and
audit.

### 2.7 Administration APIs

Admin endpoints must be separate permission scopes: - review
advertiser - review publisher/property - review creative/campaign -
pause/remove campaign/property - investigate fraud - reconcile
transactions - approve payout - create adjustment/refund

## 3. Error model

Use a consistent envelope:

``` json
{
  "error": {
    "code": "CAMPAIGN_NOT_ELIGIBLE",
    "message": "The campaign is not eligible for this operation.",
    "request_id": "opaque-request-id",
    "details": []
  }
}
```

Do not expose internal stack traces, SQL errors, private policy signals
or other tenant data.

## 4. Webhook design

Webhook requirements: - Signed payloads. - Timestamp and replay
protection. - Unique provider event ID. - Durable inbox. - Idempotent
processing. - Retry policy and dead-letter handling. - Secret
rotation. - Delivery attempt history.

Provider webhook events must be reconciled with provider API/report
data. A webhook alone is not the complete accounting record.

## 5. JavaScript publisher SDK

### 5.1 Integration concept

Publisher adds a script and a placement container, then initializes the
SDK with public publisher/property identifiers. The SDK requests an ad,
renders an approved supported format and sends measurement events.

Illustrative usage (not a final production API):

``` html
<div id="aarise-ad-slot-1"></div>
<script src="https://cdn.example.invalid/ads-sdk/v1/aarise.js" async></script>
<script>
  window.AariseAds = window.AariseAds || [];
  window.AariseAds.push({
    action: "render",
    publisherId: "pub_public_id",
    propertyId: "property_public_id",
    adUnitId: "unit_public_id",
    container: "#aarise-ad-slot-1"
  });
</script>
```

The `.invalid` domain and identifiers are placeholders only.

### 5.2 SDK requirements

-   Small bundle and asynchronous loading.
-   No blocking of publisher page rendering.
-   Responsive placement handling.
-   Lazy loading when appropriate.
-   Consent/privacy signal integration.
-   Safe DOM rendering; no arbitrary advertiser JavaScript execution.
-   Cross-origin protections.
-   Content Security Policy compatibility guidance.
-   Measurement token handling.
-   Click tracking through controlled redirect or signed reference.
-   Duplicate initialization protection.
-   Error/no-fill callback.
-   Debug/test mode.
-   Version and compatibility reporting.
-   Publisher category/format restrictions.
-   Accessible rendering.
-   No hidden tracking or fingerprinting.

### 5.3 SDK security

-   Public publisher IDs are not secrets.
-   Signed delivery tokens are short-lived and scoped.
-   Server verifies event tokens.
-   SDK cannot set billable price or self-declare a valid impression.
-   Rate limits and origin/property checks reduce abuse but are not
    treated as proof of legitimacy.
-   Do not trust client-side event claims without server-side
    validation.

## 6. Mobile SDK roadmap

Later native Android/iOS SDKs should support: - App/property
verification. - Ad request and format compatibility. - Native banner and
native ad rendering. - Lifecycle and foreground/background behaviour. -
Consent and privacy APIs. - Measurement and click tracking. -
App-ads.txt support where applicable. - Versioned adapters. - Test mode
and sample apps. - Crash/performance monitoring.

Do not ship mobile SDKs until platform-specific privacy, app-store
policy, consent, measurement and testing requirements are reviewed.

## 7. API security

-   Management APIs require authenticated user and organization
    membership.
-   SDK endpoints use public identifiers plus signed request/measurement
    tokens.
-   Rate limit by IP, publisher, property, placement and risk signals.
-   Validate origins but do not rely on CORS as authentication.
-   Restrict upload endpoints using pre-signed URLs and short expiry.
-   Validate all destination URLs server-side.
-   Apply request size and schema limits.
-   Protect against SSRF in destination scanners.
-   Avoid open redirect endpoints.
-   Use idempotency on financial mutations.
-   Rotate and revoke keys.
-   Log actor and request ID without secrets.

## 8. Versioning and compatibility

-   API version changes for breaking contract changes.
-   SDK follows semantic versioning.
-   Maintain a supported SDK window.
-   Server must support a defined minimum SDK version and gracefully
    reject obsolete versions.
-   Event schemas are versioned independently.
-   Deprecation notices include date, migration guide and sunset date.
-   Contract tests run against every supported SDK version.

## 9. Required future deliverables

-   OpenAPI 3.x specification.
-   JSON Schemas for every event.
-   SDK public API reference.
-   Authentication and signing specification.
-   Webhook catalogue.
-   Rate-limit table.
-   Error-code catalogue.
-   Example publisher integration.
-   Sandbox/test environment guide.
-   Versioning and deprecation policy.
