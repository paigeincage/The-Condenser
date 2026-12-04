import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}', 'server/src/**/*.test.{ts,tsx}'],
    exclude: ['node_modules/**', 'dist/**', 'server/dist/**', 'tests/**'],
  },
});
