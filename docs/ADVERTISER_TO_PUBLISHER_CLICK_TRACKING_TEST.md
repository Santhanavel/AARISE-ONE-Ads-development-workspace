# AARISE ONE Ads — End-to-End Advertiser, Creative Approval & Publisher Click Tracking Test

## 1. Environment & Governance

- **Environment:** Local Development & Sandbox Mode (`APP_ENV=development`, `SANDBOX_MODE=true`, `DEFAULT_MARKET=IN`, `DEFAULT_CURRENCY=INR`).
- **Financial Safety:** `LIVE_PAYMENTS_ENABLED=false`, `LIVE_PAYOUTS_ENABLED=false`. Test-mode events (`isTest: true`) never debit advertiser wallets or create payable publisher earnings.
- **Note:** No passwords, MFA seeds, session secrets, or signing keys are included in this report.

---

## 2. Persisted Record IDs (Live Local Server Run)

| Entity | Name / Description | ID |
| --- | --- | --- |
| **Advertiser Organization** | `AARISE Demo Advertiser` (India / INR) | `d83bb034-3a99-4674-8f75-d61a66fe633f` |
| **Advertiser User** | `aarise.demo.1797413926206@aarise.local` | `0a20cb8b-740c-408b-81ca-f913f687d0ff` |
| **Advertiser Profile** | Business Profile (Approved) | `43194050-0105-4c0a-b210-a2cd9a772492` |
| **Video Campaign** | `AARISE Video Campaign` (CPM, Approved, Sandbox Funded) | `6bcc9a05-8daf-4d45-b985-fd30181b3f7e` |
| **Video Creative** | `AARISE Brand Video` (`video/mp4`, Approved) | `236374cd-f9ae-4d2b-b54e-45ecba794366` |
| **Video Asset** | `aarise-brand-video.mp4` (`2,780,196` bytes) | `a578be95-7109-43fe-bf89-ca5081c07619` |
| **Banner Campaign** | `AARISE Banner Campaign` (CPC, Approved, Sandbox Funded) | `351bcd52-e250-4907-9b23-b1b26e1a8254` |
| **Banner Creative** | `AARISE Premium Banner` (`image/png`, 728×90, Approved) | `aeb776b7-e3a1-437d-8b25-da3078e5ca8d` |
| **Banner Asset** | `aarise-premium-banner.png` (`7,550` bytes) | `0bb45e1e-0b8a-4b72-a194-a97eaf7ccbd1` |
| **Publisher Organization** | `TechBlog Media` (India / INR, Approved) | `4d74aaae-4e0e-4933-93ce-07bd4a16fffc` |
| **Publisher Property** | `TechBlog Local Demo` (`localhost`, Verified & Approved) | `b47826aa-6578-459c-ab73-1c6d2bd92432` |
| **Banner Ad Unit** | `TechBlog Banner 728x90` (`banner` / `image_banner`, Approved) | `415bb5eb-10a5-400c-9e2c-3096c8da51da` |
| **Video Ad Unit** | `TechBlog Video Player` (`video` / `video`, Approved) | `9f5ac4d6-3ab6-4724-82c4-63f707abb029` |

---

## 3. Moderation Approval Records

All advertiser, campaign, creative, publisher, property, and ad-unit approvals were executed via the MFA-verified Super Admin moderation endpoints (`/api/v1/admin/moderation/*`) and completed at **`2026-12-16T09:39:53.101Z`** with decision `"approve"` and reason code `"APPROVED"`.

---

## 4. Delivery API & Event Tracking Evidence (`/demo/advertisements`)

- **Delivery Endpoint:** `POST /api/v1/delivery/requests` (also exposed at `POST /v1/delivery/requests`).
  - **Banner Delivery (`deliveryId=9dc33b0c-12d0-4958-9240-a70f974fc4e6` & `2db02931-8890-49bd-a3f6-f5a6e9986acf`):** HTTP `200`, `decision: "filled"`, `format: "image_banner"`, `label: "Sponsored"`, `ctaText: "Learn More"`, `destinationUrl: "http://localhost:3000/demo/destination"`, `assetUrl: "/api/v1/public/assets/0bb45e1e-0b8a-4b72-a194-a97eaf7ccbd1"`.
  - **Video Delivery (`deliveryId=43486f85-7b10-403d-a237-390b04569578` & `2fb74dd9-6723-4bd0-885b-d7e1fed0d4b1`):** HTTP `200`, `decision: "filled"`, `format: "video"`, `label: "Sponsored"`, `ctaText: "Learn More"`, `destinationUrl: "http://localhost:3000/demo/destination"`, `assetUrl: "/api/v1/public/assets/a578be95-7109-43fe-bf89-ca5081c07619"`.
- **Accepted Click Events (`POST /api/v1/events/batch` -> HTTP `202`):**
  - Banner Click #1: `eventId=c102cb59-cb38-4337-9e06-8d64385f1ae2` (`accepted: true`, `billable: false`, `chargedMinor: 0`, `deduplicated: false`, `reason: "TEST_EVENT_NOT_BILLABLE"`)
  - Video Click #1: `eventId=975086eb-a204-446b-9997-36a6ba32cae7` (`accepted: true`, `billable: false`, `chargedMinor: 0`, `deduplicated: false`, `reason: "TEST_EVENT_NOT_BILLABLE"`)
  - Banner Click #2 (after reload): `eventId=6e0fc7bf-2ca2-42db-b2f1-cbec0c527440` (`accepted: true`, `billable: false`, `chargedMinor: 0`, `deduplicated: false`, `reason: "TEST_EVENT_NOT_BILLABLE"`)

---

## 5. Publisher & Advertiser Dashboard Analytics (Persisted Server State)

### Publisher Dashboard (`/publisher`, `TechBlog Media`)
- **Totals:** `8` deliveries • `3` impressions • `3` clicks • `11` test-mode events (non-billable) • `0` billable events • `INR 0.00 payable` • Latest Event: `2026-12-16 09:47:52.614+00`
- **By Format:**
  - **Banner:** `5` deliveries • `2` impressions • `2` clicks
  - **Video:** `3` deliveries • `1` impression • `1` click
- **By Ad Unit:**
  - `TechBlog Banner 728x90` (`banner`): `5` deliv • `2` impr • `2` clicks
  - `TechBlog Video Player` (`video`): `3` deliv • `1` impr • `1` click
- **By Creative / Campaign:**
  - `AARISE Brand Video` (`AARISE Video Campaign • video`): `1` click / `1` impr
  - `AARISE Premium Banner` (`AARISE Banner Campaign • image_banner`): `2` clicks / `2` impr

### Advertiser Dashboard (`/advertiser`, `AARISE Demo Advertiser`)
- **Sandbox Wallet:** `Avail: INR 1000.00` • `Reserved: INR 2000.00` • `Spend: INR 0.00`
- **Campaign Performance:**
  - `AARISE Video Campaign (CPM)`: `3` deliv • `1` impr • `1` click • Spend: `INR 0.00`
  - `AARISE Banner Campaign (CPC)`: `5` deliv • `2` impr • `2` click • Spend: `INR 0.00`
  - **Test Events:** `11 (Non-Billable)` • **Billable:** `0`

---

## 6. Financial Reconciliation & Automated Test Results

- **SDK Bundle Build (`npm.cmd run build --workspace=@aarise/sdk-web`):** Passed (`7.4kb`).
- **Workspace TypeScript (`npm.cmd run typecheck`):** Passed (`0` errors across all 13 workspaces).
- **Vitest Suite (`npm.cmd test -- --testTimeout=30000`):** Passed — **16 test files passed (16), 39 tests passed (39)** in `20.91s`, including:
  - `packages/finance/src/__tests__/advertiser-publisher-click-tracking.test.ts` (Video + Banner E2E, duplicate-event rejection, tenant isolation, and `0`-finding financial reconciliation).
  - `packages/finance/src/__tests__/e2e-lifecycle.test.ts` (20-step lifecycle acceptance test).
- **Next.js Production Build (`npm.cmd run build --workspace=@aarise/web`):** Passed (`51/51` static pages generated, zero lint or type errors).

---

## 7. Unresolved Limitations

- Automated browser verification was performed via interactive browser automation against the live local Next.js server (`http://localhost:3000`); standalone Playwright CLI / `k6` load testing / real PostgreSQL 16+ remain unavailable on this local Windows host.
- Live payments, live payouts, and non-`IN`/`INR` markets remain disabled (`SANDBOX_MODE=true`).
