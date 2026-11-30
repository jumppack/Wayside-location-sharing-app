import { defineConfig } from 'vitest/config';

// End-to-end tests run against the real Docker services (`pnpm infra:up`).
export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['test/**/*.e2e-spec.ts'],
    testTimeout: 20_000,
  },
});
