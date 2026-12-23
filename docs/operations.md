# Operations Runbook (Phases 1–8 Complete)

- **Health Check**: `GET /api/v1/health` verifies PostgreSQL connectivity (`SELECT 1`).
- **Audit Logging**: Sensitive admin actions (users, service areas, roles, stock adjustments, QC release, refunds, order overrides) append immutable records to `audit_logs` with `actor_id`, `request_id`, `reason`, and redacted snapshots.
- **Scheduled Jobs (`@milk/jobs`)**:
  - `pnpm --filter @milk/jobs job:health`: Validates `Asia/Kolkata` business date calculation.
  - `pnpm --filter @milk/jobs job:generate-orders [YYYY-MM-DD]`: Calls `POST /api/v1/internal/jobs/generate-orders` signed with HMAC-SHA256 `JOB_SIGNING_SECRET`. Executes `generateOrdersForHubDate` with `job_runs` lock, deterministic `sub:<id>:<date>` `sourceKey`, prepaid wallet reservation, FEFO allocation on `RELEASED` unexpired lots, and atomic rollback + `OrderException` on shortage or insufficient balance.
  - `pnpm --filter @milk/jobs job:generate-invoices [YYYY-MM-DD]`: Issues monthly invoices for delivered/partial orders idempotently by `INV-YYYYMM-<customerNo>`.
  - `pnpm --filter @milk/jobs job:dispatch-outbox`: Delivers pending outbox events (`notification.low_wallet`, `order.allocated`, delivery notices).
- **Rider Offline Sync**:
  - Delivery partners settle stops via `POST /api/v1/rider/deliveries/:id/confirm` or batch replay via `POST /api/v1/rider/sync`.
  - Every mutation enforces rider ownership + `manifestVersion` check (`409` on reassigned rider / stale manifest) and deduplicates via `operationId`.
- **Payment Webhooks & Refunds**:
  - `POST /api/v1/webhooks/razorpay` verifies `x-razorpay-signature` (in live mode) and deduplicates via `payment_webhooks(provider, event_id)`.
  - `POST /api/v1/admin/refunds` enforces `finance.refund.approve` and blocks cumulative refunds exceeding captured payment amounts (`422 OVER_REFUND_BLOCKED`).
- **Database Recovery**: Migrations are forward-only SQL under `packages/db/prisma/migrations/`. Never run `prisma migrate reset` or `prisma db push --accept-data-loss` in staging or production.
