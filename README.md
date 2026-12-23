# Milk Distribution Platform — Chennai Pilot (Phase 1 Foundation)

Multilingual (`en`, `ta`, `ml`) subscription-commerce and distribution platform for daily milk and dairy delivery across Chennai, designed to expand across Tamil Nadu and Kerala.

> **Status**: Phase 1 Foundation complete (awaiting Phase 1 exit gate review before Phase 2).  
> **Provisional Brand**: `Nila Dairy (Pilot)` — working name, zones, cutoffs, and prices are synthetic placeholders pending owner approval.

## Repository Layout

- `apps/web` — Next.js App Router storefront (`app/(storefront)`), role-scoped admin portal (`app/(admin)`), REST API (`app/api/v1`), services, repositories, auth/RBAC, and mock provider adapters
- `apps/customer-mobile` — React Native Expo customer shell (5 bottom tabs, `en`/`ta`/`ml` switcher, OTP login, PIN serviceability)
- `apps/delivery-mobile` — React Native Expo rider shell (staff login, offline SQLite queue foundation, `en`/`ta`/`ml` switcher)
- `packages/db` — Prisma schema, PostgreSQL SQL migrations, and synthetic Chennai pilot seed (`3` zones, `3` hubs, `9` roles, `31` permissions, `7` categories, `10` SKUs in `en`/`ta`/`ml`)
- `packages/domain` — `Asia/Kolkata` business date/cutoff rules, integer paise `BigInt` math, subscription schedule evaluation rules
- `packages/contracts` — Shared Zod schemas, enums, and DTOs
- `packages/api-client` — Typed fetch client for web and Expo apps
- `packages/i18n` — `en.json`, `ta.json`, `ml.json` dictionaries, Indian rupee (`INR`) & date formatters
- `packages/config` — Shared `tsconfig` bases and Zod environment validation
- `jobs` — Scheduled worker entry points and HMAC job signature verification
- `docs` — ADRs, OpenAPI 3.1 baseline (`docs/openapi.yaml`), operations and deployment notes
- `tests` — Integration & RBAC verification tests against PostgreSQL

## Prerequisites

- Node.js `>= 22`
- pnpm `>= 9`
- PostgreSQL 15+ (local or isolated Neon branch)

## Quick Start (Local Development)

1. Copy `.env.example` to `.env` and set `DATABASE_URL`, `DIRECT_DATABASE_URL`, and `AUTH_SECRET`:
   ```bash
   cp .env.example .env
   ```
2. Install dependencies:
   ```bash
   pnpm install
   ```
3. Generate Prisma client, apply migrations, and seed synthetic pilot data:
   ```bash
   pnpm db:generate
   pnpm db:migrate:deploy
   pnpm db:seed
   ```
4. Start the web app (`http://localhost:3000`):
   ```bash
   pnpm dev:web
   ```
5. Run checks and tests:
   ```bash
   pnpm typecheck
   pnpm test
   pnpm build:web
   pnpm test:integration
   ```

## Mock Providers (Default in Non-Production)

- **OTP (`OTP_PROVIDER=mock`)**: Uses deterministic `MOCK_OTP_CODE=123456`. Mock OTP is blocked in `NODE_ENV=production`.
- **Payments, Push, Maps, Storage**: Default to `mock` mode; live adapters require owner approval and environment configuration.

## Seeded Dev Accounts (Non-Production Only)

- Staff password for all seeded accounts: `PilotDev!2026`
  - Owner / Super Admin: `owner@pilot.example`
  - Operations Admin: `ops@pilot.example`
  - Warehouse Staff (Kodambakkam Hub): `warehouse@pilot.example`
  - Distribution Manager (Kodambakkam Hub): `dist.kodam@pilot.example`
  - Delivery Partner (Kodambakkam Hub): `rider1@pilot.example`
  - Procurement & QC: `qc@pilot.example`
  - Finance: `finance@pilot.example`
  - Support & Marketing: `support@pilot.example`
- Seeded Customer Phones (OTP `123456`): `+919000000101` (`en`), `+919000000102` (`ta`), `+919000000103` (`ml`)
- Demo Serviceable Chennai PINs (illustrative): `600024` (Kodambakkam), `600017` (T. Nagar), `600042` (Velachery)
