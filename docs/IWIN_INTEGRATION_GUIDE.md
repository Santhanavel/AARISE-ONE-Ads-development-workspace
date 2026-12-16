# AARISE ONE Ads — IWin Publisher Integration Guide

## 1. Architecture & Independence
IWin is the first-party publisher on AARISE ONE Ads and integrates through `@aarise/iwin-adapter`, which uses the **exact same public delivery and event contracts** (`POST /v1/delivery/requests`, `POST /v1/events/batch`) as external publishers.

## 2. Separate Portal Contexts
Register two separate approved properties under IWin's publisher organization:
1. **`student_portal`** (`audienceContext: "student_portal"`) — Permitted zones: `student_dashboard`, `student_resources`.
2. **`institute_portal`** (`audienceContext: "institute_portal"`) — Permitted zones: `institute_dashboard`, `institute_resources`.

## 3. Mandatory No-Ad & Privacy Rules
- **Prohibited Zones (Enforced in both `@aarise/iwin-adapter` and `POST /v1/delivery/requests`):**
  - `mock_test` (Active mock tests)
  - `omr_screen` (OMR examination screens)
  - `ai_tutor_answer` / `ai_tutor_explanation` (AI Tutor responses)
- **Zero Academic Data Sharing:** Never pass `marks`, `score`, `examAnswers`, `readinessRank`, `syllabusProgress`, `studentId`, or `rollNumber`. Both `assertNoAcademicData()` in `@aarise/iwin-adapter` and `DeliveryRequestSchema.strict()` on the server reject these fields.
- **Kill Switch:** Pass `disabledAdUnitIds` via runtime configuration to disable any placement immediately without redeploying IWin.

## 4. Usage Example
```ts
import { IwinAdsAdapter } from "@aarise/iwin-adapter";

const adapter = new IwinAdsAdapter({
  apiBaseUrl: process.env.NEXT_PUBLIC_ADS_API_URL!,
  publisherId: IWIN_PUBLISHER_ORG_ID,
  portal: "student_portal",
  propertyId: IWIN_STUDENT_PROPERTY_ID,
  testMode: true,
  disabledAdUnitIds: [], // Runtime kill-switch list
});

const destroy = adapter.mountPlacement({
  zone: "student_dashboard",
  adUnitId: IWIN_STUDENT_DASHBOARD_UNIT_ID,
  container: "#iwin-student-sponsored-card",
});
```
