# AARISE ONE Ads — End-to-End Integration Guide

This guide walks through the complete local advertising lifecycle from account creation to sandbox financial reconciliation.

## Stage 1: Initialize Local Environment & Seed Accounts

1. Start the server (`npm.cmd run dev`) and open `http://localhost:3000/login`.
2. Click **"Initialize Local Dev Accounts (Dev Only)"**.
   This creates:
   - Super Admin (`admin@aarise.local`)
   - Account A — Advertiser (`advertiser@aarise.local`)
   - Account B — External Publisher (`publisher@aarise.local`)
   - Account C — IWin Publisher (`iwin@aarise.local`)

## Stage 2: Advertiser Workflow (Account A)

1. Sign in as `advertiser@aarise.local` and open `/advertiser`.
2. Verify/create the Advertiser Profile (India / `IN`, `INR`).
3. Create a Campaign (CPC, CPM, or Fixed Placement) with integer minor-unit budget and timezone-aware schedule.
4. Upload an image creative (validated for MIME type, size, and dimensions).
5. Submit the advertiser profile, campaign, and creative for moderation.

## Stage 3: External Publisher & IWin Setup (Accounts B & C)

1. Sign in as `publisher@aarise.local`, open `/publisher/onboarding`, register a `localhost` property, and verify it using the dev-only local domain verification adapter (`allowLocalDevDomain` in `development` + `SANDBOX_MODE`).
2. Create an ad unit (e.g., `banner`) and submit property + ad unit for approval.
3. For IWin (`iwin@aarise.local`), verify the two separate properties (`student_portal` and `institute_portal`) and their permitted ad units (`student_dashboard`, `student_resources`, `institute_dashboard`, `institute_resources`).

## Stage 4: Super Admin Approvals (Super Admin)

1. Sign in as `admin@aarise.local` with MFA (`JBSWY3DPEHPK3PXP`).
2. Open `/admin/moderation`.
3. Approve:
   - Advertiser profile
   - Publisher profiles (External & IWin)
   - Properties (External & IWin portals)
   - Ad units
   - Campaign & creative

## Stage 5: Sandbox Funding (Account A)

1. Return to `/advertiser` as `advertiser@aarise.local`.
2. Deposit sandbox funds (`+ INR 1,000 Sandbox`) into the Advertiser Sandbox Wallet.
3. Click **"Fund (Sandbox)"** on the approved campaign to reserve its budget.

## Stage 6: SDK Integration & Demo Pages

1. As `publisher@aarise.local`, open `/publisher/sdk-wizard`, select the approved property and ad unit, and verify the generated HTML/React/Next.js/Vue code.
2. Open `/demo/publisher` to see `@aarise/sdk-web` render the approved ad in `testMode: true`, track visibility-based impressions, and track clicks.
3. Open `/demo/iwin` to test:
   - `student_portal` (`student_dashboard`, `student_resources`)
   - `institute_portal` (`institute_dashboard`, `institute_resources`)
   - Prohibited zones (`mock_test`, `omr_screen`, `ai_tutor_answer`, `ai_tutor_explanation`) — blocked by both `@aarise/iwin-adapter` and `POST /v1/delivery/requests`.
   - Academic data rejection (`marks`, `examAnswers`, etc.) — rejected at both client and server boundaries.

## Stage 7: Measurement & Financial Reconciliation

1. Verify `POST /api/v1/events/batch` ingests `render`, `impression`, and `click` events and deduplicates repeated `eventId`s.
2. Confirm `testMode: true` events produce **zero** billable charges and **zero** payable publisher earnings.
3. Open `/admin/finance` as Super Admin to inspect wallet balances, ledger entries, and run financial reconciliation (`0` findings).
