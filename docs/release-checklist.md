# Production Release Checklist & Owner Decisions (Section 14)

## 1. Automated Verification Gates

| Check | Command | Expected Outcome |
| --- | --- | --- |
| Workspace TypeScript | `pnpm typecheck` | Zero errors across `@milk/contracts`, `@milk/domain`, `@milk/config`, `@milk/i18n`, `@milk/api-client`, `@milk/db`, `@milk/jobs`, `@milk/web`, `@milk/customer-mobile`, `@milk/delivery-mobile` |
| Web ESLint | `pnpm lint` | Zero errors/warnings |
| Unit Tests | `pnpm test` | Domain IST/leap-day/cutoff/schedule/paise + i18n (`en`, `ta`, `ml` parity) suites pass |
| Integration Tests | `pnpm test:integration` | RBAC, seed, FEFO split-batch allocation, cron idempotency, shortage rollback, offline rider sync, webhook deduplication, over-refund & self-referral guards pass against PostgreSQL |
| Production Web Build | `pnpm build:web` | Next.js standalone/App Router bundle compiles cleanly |
| Jobs CLI Check | `pnpm --filter @milk/jobs job:health` | Returns `Asia/Kolkata` business date & `phases: "1-8"` |
| Secret Scan | `git grep` on staged repo | Zero credentials, `.env` files, or API keys committed |

## 2. Owner Decisions & Pilot Go-Live Configuration (Section 14)

| # | Decision Area | Pilot Default (Illustrative) | Owner Action Required Before Live Traffic |
| --- | --- | --- | --- |
| 1 | Legal Entity, GSTIN & FSSAI | Illustrative org row in `organizations` | Enter legal entity name, registered office address, GSTIN, and FSSAI dairy license numbers |
| 2 | Pilot Service Areas & Cutoffs | Kodambakkam `600024`, T. Nagar `600017`, Velachery `600042` (`21:00` IST cutoff, `05:30-07:30`) | Approve exact PIN list, geo-polygons, cutoff time, and delivery windows |
| 3 | SKU Pricing, Deposits & GST | Seeded `₹32`–`₹240` pilot prices, 5%/12% GST | Sign off final MRP, glass-bottle deposit/breakage rules, and HSN/SAC tax mapping |
| 4 | Prepaid vs Postpaid Rules | `PREPAID` default with automatic low-balance exception | Approve grace credit limit policy and auto-top-up thresholds |
| 5 | External Providers | `PAYMENT_PROVIDER=mock`, `SMS_PROVIDER=mock` | Provision live Razorpay keys + `RAZORPAY_WEBHOOK_SECRET`, MSG91/Twilio DLT templates, and Google Maps key |
| 6 | Admin Credentials | `admin` / `admin123` (`OWNER_SUPER_ADMIN`) + seeded `@pilot.example` staff | Rotate initial passwords and remove test customer accounts (`+919000000101..103`) before launch |
| 7 | Backup & Cron Scheduling | Neon PITR + `generate-orders` / `dispatch-outbox` HMAC endpoint | Enable external scheduler (GitHub Actions / Upstash QStash / Vercel Cron) using `JOB_SIGNING_SECRET` |
