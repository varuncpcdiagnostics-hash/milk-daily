# Deployment Guide (Phases 1–8)

1. **Environments**: Maintain separate staging and production Vercel projects, Neon PostgreSQL branches (`neondb`), and EAS build profiles (`development`, `preview`, `production`) for `apps/customer-mobile` and `apps/delivery-mobile`.
2. **Database Migrations**:
   - Run `pnpm db:generate` followed by `pnpm db:migrate:deploy` using `DIRECT_DATABASE_URL` before deploying new application code.
   - Seed initial pilot data safely with `pnpm db:seed` (`admin` / `admin123` is intended for initial verification — rotate via Admin Users after go-live).
3. **Vercel Monorepo Setup**:
   - Project Root Directory: `apps/web`
   - Node Version: `24.x`
   - Install Command: `cd ../.. && pnpm install`
   - Build Command: `cd ../.. && pnpm db:generate && pnpm --filter @milk/web build`
   - Deploy Command from repo root: `vercel deploy --prod --yes`
4. **Environment & Secrets**:
   - Store `DATABASE_URL`, `DIRECT_DATABASE_URL`, `AUTH_SECRET`, `JOB_SIGNING_SECRET`, `SMS_PROVIDER`, `PAYMENT_PROVIDER`, `RAZORPAY_WEBHOOK_SECRET`, and live credentials exclusively in server environment settings.
   - Never expose secrets in `NEXT_PUBLIC_*` or `EXPO_PUBLIC_*`.
5. **Cron & External Scheduler**:
   - Schedule `21:15 IST` daily trigger (`15:45 UTC`) calling `POST https://<app-domain>/api/v1/internal/jobs/generate-orders` with `x-job-signature` HMAC-SHA256 header signed by `JOB_SIGNING_SECRET`.
   - Schedule every-5-minutes trigger calling `POST /api/v1/internal/jobs/dispatch-outbox`.
6. **Launch Gates**: Live payment, SMS OTP, push, and Maps integrations stay in `mock` mode until owner decisions in [release-checklist.md](docs/release-checklist.md) are signed off.
