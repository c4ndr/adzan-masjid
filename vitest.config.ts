import { defineConfig } from 'vitest/config';
import path from 'path';

export default defineConfig({
  test: {
    environment: 'node',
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
