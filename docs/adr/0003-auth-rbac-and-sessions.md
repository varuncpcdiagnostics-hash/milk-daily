# ADR-0003: Authentication, Session Rotation, and Scoped RBAC

- **Status**: Accepted (Phase 1)
- **Context**: Customers authenticate via phone OTP, while staff/riders authenticate via staff credentials across web and mobile clients with strict role and hub boundaries.
- **Decision**:
  - Issue short-lived HMAC-SHA256 signed access tokens (15 min) paired with opaque refresh tokens whose SHA-256 hashes are stored in `sessions`. Refresh rotates the token and revokes the user's active sessions if reuse is detected.
  - Web uses `HttpOnly`, `SameSite=Lax`, `Secure` (in production) cookies with `Origin` CSRF validation on cookie-authenticated mutations. Mobile uses Expo SecureStore + Bearer tokens.
  - Every protected endpoint enforces `requireAuth` and `requirePermission(ctx, permission, hubId?)` server-side rather than relying on UI visibility.
- **Consequences**: Explicit authorization boundaries prevent privilege escalation (e.g., warehouse staff approving refunds or hub-scoped staff acting on other hubs).
