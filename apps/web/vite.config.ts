import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Di Docker, API diakses lewat nama service `api`; di luar Docker lewat localhost.
const apiTarget = process.env.API_PROXY_TARGET ?? 'http://localhost:3000';

// Library inti yang jarang berubah dipisah agar tetap ter-cache di browser antar rilis (NFR-02).
const VENDOR =
  /[\\/]node_modules[\\/](react|react-dom|scheduler|react-router|@tanstack[\\/]react-query|@tanstack[\\/]query-core)[\\/]/;

export default defineConfig({
  plugins: [react()],
  build: {
    // Chunk vendor (React 19 + React Router + TanStack Query) ±570 kB / ±175 kB gzip, wajar untuk aplikasi internal.
    chunkSizeWarningLimit: 650,
    rollupOptions: {
      output: {
        manualChunks: (id) => (VENDOR.test(id) ? 'vendor' : undefined),
      },
    },
  },
  server: {
    host: '0.0.0.0',
    port: 5173,
    strictPort: true,
    // Nama service Docker (untuk uji tampilan otomatis dari container lain di jaringan compose).
    allowedHosts: ['web'],
    proxy: {
      '/api': { target: apiTarget, changeOrigin: true },
      '/storage': { target: apiTarget, changeOrigin: true },
      // URL cetak lama -> redirect di API (PRD §14.3).
      '^/pemesanan/print/': { target: apiTarget, changeOrigin: true },
      '^/service/(print|servicExport)/': { target: apiTarget, changeOrigin: true },
    },
  },
});
