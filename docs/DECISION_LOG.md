# AARISE ONE Ads — Decision Log

Records architectural, product, financial, and operational decisions, including any conflicts or open questions from the planning pack.

---

## 1. Recorded Technical & Architectural Decisions

| ID | Decision | Alternatives Considered | Rationale & Impact | Status |
|---|---|---|---|---|
| **DEC-001** | **Monorepo with npm workspaces** (`apps/*`, `packages/*`) | pnpm workspaces, separate repos | `npm.cmd` (v11.17.0) and Node `v24.19.0` are installed locally; `pnpm` is not installed. npm workspaces require zero extra global tooling and support clean domain boundaries (`contracts`, `database`, `domain`, `auth`, `sdk-web`, `payments`, `iwin-adapter`). | Proposed (Phase 1) |
| **DEC-002** | **Next.js App Router + TypeScript strict mode + Tailwind CSS + Radix UI** | Remix, Vite SPA + separate Express | Matches `Doc/03_SYSTEM_ARCHITECTURE.md` §4 baseline. Allows unified portals (`/advertiser`, `/publisher`, `/admin`, `/docs`) while keeping hot-path delivery (`/v1/delivery/requests`) and event ingest (`/v1/events/batch`) isolated in dedicated domain services/handlers extractable to standalone Node services. | Approved in Doc/03 (Proposed implementation) |
| **DEC-003** | **PostgreSQL via Drizzle ORM (`drizzle-orm/pg-core`) + PGlite for local/CI disposable tests** | Requiring Docker/local Postgres immediately | `docker` and `psql` are not installed on the local machine. Using standard PostgreSQL schema (`pg-core`) with `@electric-sql/pglite` for disposable local & unit/integration test databases guarantees 100% SQL/Postgres compatibility without blocking local development, while staging/production use managed PostgreSQL. | Proposed (Phase 1) |
| **DEC-004** | **Exact integer minor-unit monetary arithmetic (`bigint` / integer cents/paise)** | Floating-point `number`, string decimals everywhere | Enforces `Doc/04_DATA_MODEL_AND_LEDGER.md` §1.4 invariant ("never floating point for money"). All amounts stored as integer minor units + explicit ISO-4217 currency code. CPM fractional accumulation uses explicit deterministic remainder/rounding rules. | Approved in Doc/04 |
| **DEC-005** | **One user identity with organization-scoped memberships & RBAC** | Global `user_type` column | Enforces `Doc/01_PRODUCT_REQUIREMENTS.md` §6: a single user can belong to multiple advertiser and/or publisher organizations with independent workspaces, roles, and ledgers. | Approved in Doc/01 |
| **DEC-006** | **IWin treated strictly as a first-party publisher** | Hardcoded IWin ad logic or shared academic DB | Enforces Master Prompt §1.2–1.3: IWin integrates via public SDK/API contracts, separate Student/Institute placement IDs, strict no-ad zones (mock tests, OMR, intrusive AI Tutor), and zero academic data sharing. | Approved in Master Prompt |
| **DEC-007** | **Payment/payout providers behind `PaymentProvider` & `PayoutProvider` interfaces (Sandbox only)** | Hardcoding Razorpay SDK calls | Enforces `Doc/00_README_AND_DECISIONS.md` §2 & Master Prompt §5.12: Razorpay is an initial candidate, not verified for all global corridors. Development uses sandbox/mock adapters; live payments/payouts remain disabled pending explicit approval. | Approved in Doc/00 & Master Prompt |

---

## 2. Document Conflicts / Clarifications Identified

| ID | Topic | Source A | Source B | Resolution / Impact |
|---|---|---|---|---|
| **CONF-001** | **Phase numbering alignment** | `Doc/09_ROADMAP_ACCEPTANCE_AND_RISKS.md` uses 7 phases (0–6) where Delivery is Phase 2 and Billing is Phase 3. | Master Prompt / User Prompt uses 9 phases (0–8) where Publisher Platform is Phase 3, Delivery is Phase 4, SDK & IWin is Phase 5, Billing/Ledger is Phase 6, Admin/Security/Analytics is Phase 7, QA/Hardening is Phase 8. | Follow the **User Prompt's Phase 0–8 sequence** per documentation precedence rule #1 ("My latest explicit instructions"). |

---

## 3. Open Decisions Requiring User Approval (Before Live / Commercial Activation)

Per `Doc/10_REFERENCES_AND_GLOSSARY.md` §4 and Master Prompt §14:
1. **Local vs. Managed PostgreSQL:** Confirm whether to use PGlite for local dev/testing until a managed PostgreSQL URL is provided.
2. **Initial Pilot Markets & Currencies:** Confirm initial enabled country code(s) (e.g., `IN`) and currency (e.g., `INR`, `USD`) for the market enablement matrix (all others disabled by default).
3. **Default Platform Revenue Share & Minimums:** Confirm default publisher revenue share % (e.g., 70/30 split for dev/test), minimum advertiser deposit, and minimum payout threshold.
4. **Live Payment / Payout Gate:** Remains strictly **disabled (sandbox mode only)** until explicit approval and merchant/legal verification.
