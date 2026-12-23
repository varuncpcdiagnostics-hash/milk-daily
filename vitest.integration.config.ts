import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
  test: {
    include: ['tests/integration/**/*.test.ts'],
    testTimeout: 20000,
    hookTimeout: 20000,
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'apps/web/src'),
      '@milk/db': path.resolve(__dirname, 'packages/db/src/index.ts'),
      '@milk/contracts': path.resolve(__dirname, 'packages/contracts/src/index.ts'),
      '@milk/domain': path.resolve(__dirname, 'packages/domain/src/index.ts'),
      '@milk/i18n': path.resolve(__dirname, 'packages/i18n/src/index.ts'),
      '@milk/config': path.resolve(__dirname, 'packages/config/src/index.ts'),
      '@milk/api-client': path.resolve(__dirname, 'packages/api-client/src/index.ts'),
      'next/server': path.resolve(__dirname, 'apps/web/node_modules/next/server.js'),
      'next/headers': path.resolve(__dirname, 'apps/web/node_modules/next/headers.js'),
    },
  },
});
