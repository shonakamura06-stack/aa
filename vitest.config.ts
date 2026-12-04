import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts', 'src/**/*.test.ts'],
    exclude: ['ponytail/**', 'skills/**', 'node_modules/**', 'dist/**'],
  },
});
