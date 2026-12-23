# Operations Runbook (Phase 1 Baseline)

- **Health Check**: `GET /api/v1/health` verifies PostgreSQL connectivity (`SELECT 1`).
- **Audit Logging**: Sensitive admin actions (user creation, role assignment, service area updates) append immutable records to `audit_logs` with `actor_id`, `request_id`, `reason`, and redacted snapshots.
- **Job Runner**: `pnpm --filter @milk/jobs job:health` validates `Asia/Kolkata` business date calculation. Scheduled Phase 2+ jobs will authenticate via HMAC `JOB_SIGNING_SECRET`.
- **Database Recovery**: Migrations are forward-only SQL under `packages/db/prisma/migrations/`. Never run `prisma migrate reset` or `prisma db push --accept-data-loss` in staging or production.
