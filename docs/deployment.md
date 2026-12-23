# Deployment Guide (Phase 1 Baseline)

1. **Environments**: Maintain separate staging and production Vercel projects, Neon PostgreSQL branches, and EAS build profiles (`development`, `preview`, `production`).
2. **Migrations**: Run `pnpm --filter @milk/db db:migrate:deploy` using `DIRECT_DATABASE_URL` before rolling new application code.
3. **Secrets**: Store `DATABASE_URL`, `DIRECT_DATABASE_URL`, `AUTH_SECRET`, `JOB_SIGNING_SECRET`, and live provider keys exclusively in server environment settings. Never expose secrets in `NEXT_PUBLIC_*` or `EXPO_PUBLIC_*`.
4. **Launch Gates**: Live payment, SMS OTP, and Google Maps/Cloudinary integrations remain disabled (`mock` mode) until owner decisions and compliance reviews in Section 14 are signed off.
