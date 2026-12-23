import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import type { NextConfig } from 'next';

const rootEnv = resolve(process.cwd(), '../../.env');
if (!process.env.DATABASE_URL && existsSync(rootEnv) && typeof process.loadEnvFile === 'function') {
  process.loadEnvFile(rootEnv);
}

const nextConfig: NextConfig = {
  outputFileTracingRoot: resolve(process.cwd(), '../..'),
  serverExternalPackages: ['@prisma/client'],
  outputFileTracingIncludes: {
    '/api/**/*': [
      '../../node_modules/.pnpm/@prisma+client*/node_modules/.prisma/client/*.node',
      '../../node_modules/.pnpm/@prisma+client*/node_modules/.prisma/client/schema.prisma',
    ],
  },
  transpilePackages: [
    '@milk/api-client',
    '@milk/config',
    '@milk/contracts',
    '@milk/domain',
    '@milk/i18n',
  ],
};

export default nextConfig;
