# AARISE ONE Ads — IWin Publisher Configuration

- **Organization:** `IWin Learning` (`IWin Learning Pvt Ltd`)
- **Ownership Classification:** `publisherOwnershipType = "first_party"`
- **Separate Properties:**
  1. `student_portal` (`audienceContext = "student_portal"`) — Permitted placements: `student_dashboard`, `student_resources`.
  2. `institute_portal` (`audienceContext = "institute_portal"`) — Permitted placements: `institute_dashboard`, `institute_resources`.
- **Thin Policy Adapter (`@aarise/iwin-adapter`):** Wraps `@aarise/sdk-web` (`AariseAdsClient`) without duplicating delivery, tracking, or billing. Enforces:
  - Prohibited no-ad zones: `mock_test`, `omr_screen`, `ai_tutor_answer`, `ai_tutor_explanation` (also enforced server-side in `decideAd`).
  - Academic-data rejection (`marks`, `score`, `examAnswers`, `readinessRank`, `syllabusProgress`, `studentId`, `rollNumber`) at both client adapter and `DeliveryRequestSchema.strict()`.
  - Runtime `disabledAdUnitIds` kill switch.
