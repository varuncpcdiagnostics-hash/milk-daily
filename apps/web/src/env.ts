import { parseServerEnv, type ServerEnv } from '@milk/config';

let cachedEnv: ServerEnv | null = null;

export function getServerEnv(): ServerEnv {
  if (cachedEnv) return cachedEnv;
  const fallbackSecret =
    process.env.NODE_ENV === 'production'
      ? process.env.AUTH_SECRET
      : process.env.AUTH_SECRET ?? 'dev-only-insecure-auth-secret-32chars';

  const vercelUrl = process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : undefined;
  cachedEnv = parseServerEnv({
    ...process.env,
    APP_BASE_URL: process.env.APP_BASE_URL ?? vercelUrl ?? 'http://localhost:3000',
    DATABASE_URL:
      process.env.DATABASE_URL ??
      (process.env.NODE_ENV === 'production'
        ? undefined
        : 'postgresql://postgres:postgres@localhost:5432/milk_platform?schema=public'),
    AUTH_SECRET: fallbackSecret,
  });
  return cachedEnv;
}

export function resetServerEnvCache() {
  cachedEnv = null;
}
