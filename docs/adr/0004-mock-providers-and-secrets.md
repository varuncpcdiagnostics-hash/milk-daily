# ADR-0004: Mock External Providers and Secret Isolation

- **Status**: Accepted (Phase 1)
- **Context**: Payment gateways, SMS OTP, push notifications, maps, and asset storage must not be activated with real credentials during Phase 1 development.
- **Decision**:
  - Default `OTP_PROVIDER`, `PAYMENT_PROVIDER`, `PUSH_PROVIDER`, `MAPS_PROVIDER`, and `STORAGE_PROVIDER` to `mock`.
  - Block `OTP_PROVIDER=mock` when `NODE_ENV=production`.
  - Restrict mobile public environment variables strictly to `EXPO_PUBLIC_API_BASE_URL`; database and provider secrets remain server-only.
- **Consequences**: Full end-to-end development and integration testing work offline without paid accounts or leaked credentials.
