# AARISE ONE Ads — Portal Architecture

## 1. Core Architectural Principle

**One advertising network. One common publisher architecture. One SDK. One delivery engine. One measurement system. Separate role-based portal experiences.**

`AppShell` (`apps/web/src/components/app-shell.tsx`) enforces strict portal separation via `portalMode` (`admin` | `advertiser` | `publisher` | `account`):
- **Super Admin Portal (`/admin/*`):** Platform-wide operations, organization directory, advertisement oversight, publisher network (first-party & third-party), delivery/event monitor, analytics, finance & reconciliation, and moderation. Contains **no** publisher SDK wizard or demo links in primary navigation.
- **Advertiser Portal (`/advertiser/*`):** Dedicated to advertiser organization owners/members for campaign creation, creative uploads, sandbox wallet & transactions, analytics, and profile management.
- **Common Publisher Portal (`/publisher/*`):** Shared identically by all third-party external publishers and AARISE ONE's first-party publisher (**IWin**). Provides profile onboarding, property registration & verification, ad unit management, the 8-step SDK Integration Wizard, and analytics/earnings.
- **Dev Sandbox Tools (`/demo/*`):** Separated from production admin navigation and clearly labeled as sandbox testing utilities.
