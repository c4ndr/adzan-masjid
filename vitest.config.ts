import { defineConfig } from 'vitest/config';
import path from 'path';

export default defineConfig({
  test: {
    environment: 'node',
    // Build standalone (.next/standalone) ikut menyalin folder tests/ — tanpa exclude ini
    // vitest defaultnya scan seluruh proyek dan menjalankan test yang sama dua kali.
    exclude: ['**/node_modules/**', '**/.next/**'],
    // File test berbagi SATU database MySQL test yang sama (bukan di-mock) — dijalankan
    // paralel bikin satu file saling hapus data punya file lain di tengah jalan.
    fileParallelism: false,
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '.'),
    },
  },
});
