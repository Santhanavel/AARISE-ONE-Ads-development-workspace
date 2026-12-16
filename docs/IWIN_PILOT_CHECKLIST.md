# Controlled IWin Pilot Readiness Checklist (Reconciled)

**Status:** Pending Staging & Pilot Environment Verification (All real-user traffic remains **DISABLED**)

| Item | Status | Verification Method | Evidence Location | Responsible Role | Date Completed |
|---|---|---|---|---|---|
| 1. IWin registered as standard publisher org (`capabilities: ["publisher"]`) with approved `publisher_profile` | **Pending** | Staging onboarding + `publisher_reviewer` MFA approval | `packages/publisher/src/profile.ts` | Publisher Reviewer | — |
| 2. Separate `student_portal` & `institute_portal` properties verified & approved | **Pending** | Staging DNS TXT / HTML meta / file verification + MFA approval | `packages/publisher/src/properties.ts` | Publisher Reviewer | — |
| 3. Only approved ad units configured with `"Sponsored"` label & `testModeEnabled: true` | **Pending** | Staging ad unit creation + moderation approval | `packages/publisher/src/ad-units.ts` | Publisher Reviewer | — |
| 4. Prohibited no-ad zones (`mock_test`, `omr_screen`, `ai_tutor_answer`, `ai_tutor_explanation`) blocked | **Passed (Unit/jsdom)** / **Pending (Staging E2E)** | Unit/jsdom tests + Staging Playwright E2E | `packages/iwin-adapter/src/__tests__/iwin-adapter.test.ts`, `e2e/critical-flows.spec.ts` | QA Lead / IWin Tech Lead | 2026-12-16 (Unit) |
| 5. Academic data (`marks`, `examAnswers`, `readinessRank`, `syllabusProgress`) rejected | **Passed (Unit/jsdom)** / **Pending (Staging E2E)** | `assertNoAcademicData()` + `DeliveryRequestSchema.strict()` tests | `packages/delivery/src/__tests__/delivery.test.ts`, `iwin-adapter.test.ts` | Security / QA Lead | 2026-12-16 (Unit) |
| 6. Sandbox financial isolation (`LIVE_PAYMENTS_ENABLED=false`, `LIVE_PAYOUTS_ENABLED=false`, `isTest: true` never bills) | **Passed (Unit/Integration)** / **Pending (Staging)** | Automated financial integrity tests + config check | `packages/finance/src/__tests__/finance.test.ts` | Finance Operator | 2026-12-16 (Unit) |
| 7. Emergency kill-switch (`delivery_service`) halts delivery (`503 SERVICE_HALTED`) & restores cleanly | **Passed (Unit)** / **Pending (Staging Drill)** | `isPlatformSwitchHalted()` test + live staging drill | `packages/admin/src/__tests__/admin.test.ts` | SRE / Super Admin | 2026-12-16 (Unit) |
| 8. Real PostgreSQL 16+ & Redis staging verification | **Blocked** | CI/Staging PostgreSQL 16 + Redis execution | `.github/workflows/ci.yml` | DevOps / SRE | — |
