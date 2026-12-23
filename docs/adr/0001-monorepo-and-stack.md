# ADR-0001: Monorepo Layout and Technology Stack

- **Status**: Accepted (Phase 1)
- **Context**: The platform requires a responsive customer storefront, role-based operations/admin portal, shared REST API, customer Android app, delivery-partner Android app, scheduled jobs, and shared domain logic.
- **Decision**:
  - Use a `pnpm` workspace monorepo with `apps/web` (Next.js App Router + TypeScript + Tailwind CSS), `apps/customer-mobile` and `apps/delivery-mobile` (React Native Expo + Expo Router), and `packages/*` (`db`, `domain`, `contracts`, `api-client`, `i18n`, `config`).
  - Keep business logic inside `packages/domain` and `apps/web/src/services/`, keeping UI components and Next.js route handlers thin.
- **Consequences**: Shared Zod contracts and typed API client prevent drift across web and mobile builds.
