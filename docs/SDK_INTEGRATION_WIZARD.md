# AARISE ONE Ads — SDK Integration Wizard Guide

The **SDK Integration Wizard** is available at `/publisher/sdk-wizard` (linked directly from `/publisher`).

## 8-Step Workflow

1. **Select Website / Property:** Choose an approved publisher property belonging to your organization (real `propertyId` loaded from `/api/v1/organizations/{orgId}/properties`).
2. **Select Approved Ad Unit:** Choose an approved ad unit under that property (real `adUnitId` loaded from `/api/v1/organizations/{orgId}/ad-units`).
3. **Select Integration Method:** Pick **Plain HTML / JS**, **React**, **Next.js**, or **Vue**.
4. **Generated Integration Code:** The wizard generates copy-pasteable code populated with your actual `publisherId`, `propertyId`, `adUnitId`, and `testMode: true`.
5. **Copy Code:** Click **Copy Code** to copy the snippet to your clipboard.
6. **Open Integration Test Page:** Open `/demo/publisher` (for external publishers) or `/demo/iwin` (for IWin portal testing).
7. **Verify Live Delivery, Rendering, Impression & Click:** Run the inline **Live Delivery Check** (`POST /v1/delivery/requests`) directly in the wizard to confirm `filled` vs `no_fill` and inspect the signed `deliveryToken`.
8. **Diagnostics & Troubleshooting:** View real-time status checks (publisher approval, property verification, ad unit approval, and test-mode isolation).
