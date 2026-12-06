import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/server.ts'],
  format: ['esm'],
  target: 'node22',
  platform: 'node',
  clean: true,
  sourcemap: true,
  // Paket workspace (TypeScript mentah) ikut dibundel; dependensi npm tetap eksternal.
  noExternal: [/^@reparasi\//],
});
