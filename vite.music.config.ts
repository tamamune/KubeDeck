import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Android対応ミュージックプレイヤー（PWA）用の Vite 設定
export default defineConfig({
  root: path.resolve(__dirname, 'src/music'),
  base: './',
  plugins: [react()],
  build: {
    outDir: path.resolve(__dirname, 'dist-music'),
    emptyOutDir: true,
  },
  server: {
    port: 5174,
    host: true,
  },
  preview: {
    port: 5174,
    host: true,
  },
});
