import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// 開発サーバー（npm run dev）用のVite設定
export default defineConfig({
  plugins: [react()],
  server: {
    open: '/options.html',
  },
});
