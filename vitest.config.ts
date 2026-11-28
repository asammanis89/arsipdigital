import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    testTimeout: 60000,
    // MySQL runs share one database, so test files must not run in parallel.
    fileParallelism: !process.env.TEST_MYSQL_URL,
  },
});
