# 04 --- Data Model, Financial Ledger and Data Governance

**Product:** AARISE ONE Ads\
**Version:** 1.0\
**Status:** Conceptual entity catalogue; not a final SQL schema

## 1. Data design principles

1.  PostgreSQL is the transactional source of truth for accounts,
    campaigns, inventory and financial records.
2.  Every tenant-owned record is organization-scoped.
3.  Use UUID/ULID identifiers; do not expose sequential internal IDs
    publicly.
4.  Use exact decimal or integer minor-unit amounts; never floating
    point for money.
5.  Every monetary row carries currency.
6.  Store timestamps in UTC; retain relevant timezone identifiers for
    display and contractual scheduling.
7.  Financial events are append-only; corrections use compensating
    entries.
8.  Event ingestion is idempotent.
9.  Use versioned schemas for public events and API contracts.
10. Avoid storing personal data that is not necessary for an explicit
    purpose.

## 2. Identity and organization entities

### users

-   id
-   email and verification state
-   phone and verification state where collected
-   authentication subject/provider reference
-   status
-   created_at, updated_at

### organizations

-   id
-   legal_name
-   display_name
-   entity_type
-   country_code
-   status
-   capabilities (advertiser, publisher)
-   created_at, updated_at

### organization_memberships

-   id
-   organization_id
-   user_id
-   membership_status
-   invited_by
-   joined_at

### roles / permissions / membership_roles

Use explicit role and permission mapping. Enforce organization-scoped
authorization.

### verification_cases

-   subject type and ID
-   verification type
-   status
-   provider/reference
-   evidence references
-   reviewer
-   reason codes
-   created/updated timestamps Sensitive evidence should be encrypted
    and access-restricted.

## 3. Advertiser entities

### advertiser_profiles

-   organization_id
-   business category
-   website
-   billing profile reference
-   verification state

### campaigns

-   id, advertiser_organization_id
-   name, objective
-   campaign state
-   currency
-   total budget and optional daily budget
-   start/end timestamps
-   timezone
-   pricing model
-   created/updated

### campaign_versions

Immutable version snapshots for targeting, pricing, schedule and
creative association. Approval applies to a specific version.

### campaign_targeting

Normalized or versioned JSON schema for geography, language, device,
platform, context and inventory constraints. Validate against a
versioned schema.

### campaign_budget_reservations

-   campaign_id
-   amount/currency
-   reserved/released/consumed amounts
-   state
-   effective period Reservations must reconcile to wallet and campaign
    charges.

## 4. Creative entities

### creatives

-   advertiser organization
-   format
-   headline/body/CTA
-   destination URL
-   status
-   current version

### creative_versions

-   creative_id
-   immutable content snapshot
-   asset references
-   checksum
-   moderation state
-   approved_by/at
-   rejection reason

### creative_assets

-   object storage key
-   MIME type
-   dimensions/duration
-   file size
-   scan status
-   checksum
-   retention classification

### destination_reviews

-   URL and normalized host
-   redirect chain summary
-   scan timestamp
-   result
-   reviewer/evidence

Never store active executable advertiser code as an MVP creative format.

## 5. Publisher and inventory entities

### publisher_profiles

-   organization_id
-   publisher category
-   payout profile reference
-   verification state

### publisher_properties

-   publisher organization
-   property type: website or app
-   canonical domain/package identifier
-   display name
-   category
-   country/regions
-   ownership verification state
-   policy state

### property_verification_methods

DNS TXT, HTML file, meta tag, store/developer evidence or approved
manual verification.

### ad_units

-   property_id
-   placement name
-   supported format(s)
-   size constraints
-   placement type/location
-   status
-   configuration version

### placement_restrictions

-   blocked categories
-   blocked advertiser IDs where supported
-   allowed formats
-   contextual restrictions
-   effective dates

### publisher_revenue_share_agreements

-   publisher organization/property/placement scope
-   share percentage or agreed commercial formula
-   currency/contract reference
-   effective_from/effective_to
-   approval metadata

Historical earnings must use the agreement effective at the time of
qualifying delivery, not the current agreement.

## 6. Delivery and event entities

### ad_requests

Store request identifiers and operational metadata at an appropriate
retention level. Avoid unnecessary raw personal identifiers.

### ad_decisions

-   delivery_id
-   request_id
-   publisher/property/placement
-   selected campaign/creative
-   decision reason category
-   decision timestamp
-   config version
-   signed token reference

### measurement_events

-   event_id
-   event_type
-   delivery_id
-   publisher/property/placement
-   campaign/creative
-   event_time
-   received_time
-   schema_version
-   validation state
-   deduplication key
-   non-sensitive device/context metadata

High-volume raw events may reside in event storage/analytics
infrastructure rather than long-term transactional tables.

### invalid_traffic_cases

-   event/account/property references
-   detection rule/model version
-   reason
-   severity
-   review status
-   action
-   evidence references

### billing_qualification_records

Immutable record connecting a validated event or fixed-placement
contract to a billable quantity and billing rule version.

## 7. Financial entities

### wallets

A wallet is a view/accounting container, not a mutable balance field
alone.

### ledger_accounts

Examples: - advertiser available funds - advertiser reserved funds -
advertiser campaign expense - publisher pending earnings - publisher
payable earnings - platform gross share - payment clearing -
refunds/chargebacks - tax payable/receivable where applicable

### ledger_transactions

-   id
-   transaction type
-   reference type/id
-   idempotency key
-   status
-   currency
-   effective_at
-   created_at
-   actor/source
-   metadata

### ledger_entries

-   transaction_id
-   ledger_account_id
-   debit/credit amount in minor units
-   currency
-   organization reference
-   immutable sequence

Each transaction must balance within the same currency and accounting
context. FX conversion requires explicit paired entries and a recorded
rate/source/time.

### payment_intents / payment_attempts

Track provider, provider reference, amount, currency, status, expiry,
idempotency key and reconciliation state.

### provider_webhook_inbox

Store verified webhook event IDs and processing status. Signature
verification occurs before trusted processing.

### invoices / credit_notes

Store invoice number, legal entity, bill-to, line items, tax treatment,
currency, issue date, status and immutable rendered document reference.

### publisher_earnings

Connect campaign revenue, qualifying event totals, effective share
agreement and pending/finalized/payable state.

### payout_requests / payout_attempts

Track beneficiary reference, currency, amount, approvals, provider
instruction, status, failure reason and reconciliation.

### refunds / chargebacks / adjustments

Always create compensating ledger entries and retain original
transaction linkage.

## 8. Ledger invariants

-   No direct balance overwrite.
-   No deletion or mutation of posted ledger entries.
-   Every posting has a unique idempotency key.
-   Every transaction balances.
-   Every financial entry has a currency.
-   Reserved budget cannot be spent by another campaign.
-   Campaign spend cannot exceed authorized reservation beyond
    explicitly documented tolerance.
-   Publisher earnings cannot exceed the agreed share of eligible net
    billable revenue.
-   Refunds and chargebacks reverse or adjust prior postings through new
    entries.
-   Provider settlement must reconcile to internal payment records.
-   Payout must not be marked paid solely from a client redirect.
-   Manual adjustment requires reason, actor and approval.
-   Finance staff permissions must be separated from campaign moderation
    where practical.

## 9. Data separation and privacy

-   Do not import IWin student records into the ad network.
-   Do not store exam answers, readiness scores or private academic
    analytics.
-   Prefer contextual and coarse geographic signals.
-   Avoid raw IP retention; if needed for security/fraud, restrict
    access, define purpose and retention, and assess legal basis.
-   Do not use fingerprinting to bypass consent or user choice.
-   Store consent/preference signals only as required and with
    purpose/version.
-   Separate KYC evidence from general profile access.
-   Encrypt sensitive documents and payout data.
-   Provide data subject request workflows where applicable.

## 10. Indexing and partitioning considerations

Initial indexes: - organization_id + created_at on tenant tables. -
campaign status + schedule for delivery candidate retrieval. -
property_id + placement status. - event_id and deduplication key unique
constraints. - ledger account + created_at. - provider reference unique
constraints. - payout status + created_at.

Partition high-volume event tables by time when volume justifies it. Do
not partition every table prematurely. Retention and archival must be
designed before launch.

## 11. Reporting model

Operational dashboard metrics may be eventually consistent. Financial
statements must be derived from posted ledger entries and reconciled
billing qualifications.

Maintain: - event-level facts - daily/hourly aggregates - campaign and
creative dimensions - publisher/property/placement dimensions - currency
dimensions - finalized finance facts

Every report must define timezone, currency, attribution window, event
validity state and freshness.

## 12. Data lifecycle

Define retention for: - account and verification records - creative
assets - campaign versions - delivery/event data - fraud evidence -
financial ledger and invoices - support tickets - audit logs -
consent/preference records

Retention periods vary by jurisdiction and legal obligations. Legal
counsel and finance must approve the schedule. Deletion workflows must
preserve records that must legally be retained while removing or
anonymizing other data where required.
