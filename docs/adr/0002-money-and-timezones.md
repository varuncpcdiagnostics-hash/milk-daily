# ADR-0002: Integer Paise Money and Asia/Kolkata Service Dates

- **Status**: Accepted (Phase 1)
- **Context**: Daily milk subscriptions, cutoffs, billing, and ledger entries are sensitive to floating-point rounding and UTC/IST midnight boundary mismatches.
- **Decision**:
  - Store all monetary values in PostgreSQL `BIGINT` paise and TypeScript `BigInt`; serialize money values as decimal strings in JSON APIs.
  - Persist all timestamps in UTC (`TIMESTAMPTZ`), while calculating business service dates (`@db.Date`) and daily cutoffs (`21:00` on `D-1`) strictly in `Asia/Kolkata`.
- **Consequences**: Zero floating-point drift in billing/ledger calculations and deterministic cutoff enforcement regardless of server host timezone.
