import { defineConfig } from 'vitest/config';

// Test integrasi API berjalan di container `tools` (docker compose run --rm tools pnpm test)
// terhadap db_reparasi_test (skema saja). Tabel yang dipakai test di-TRUNCATE.
export default defineConfig({
  test: {
    env: {
      NODE_ENV: 'test',
      DB_NAME: 'db_reparasi_test',
      LOG_LEVEL: 'silent',
      LOGIN_RATE_LIMIT_MAX: '1000',
      // Gambar part hasil test tidak boleh masuk folder storage/ di host.
      UPLOAD_DIR: '/tmp/reparasi-test-parts',
    },
    fileParallelism: false,
    testTimeout: 20_000,
    hookTimeout: 20_000,
  },
});
