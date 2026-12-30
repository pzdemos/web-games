import { defineConfig } from 'vite';
import { resolve } from 'path';

export default defineConfig({
  root: '.',
  base: './',
  build: {
    outDir: '/var/www/billiards',
    emptyOutDir: true,
    rollupOptions: {
      input: resolve(__dirname, 'index.html')
    }
  },
  // 本地 dev/preview 时把 WS 转发给本地房间服务器（node server.js）
  server: { proxy: { '/ws': { target: 'ws://127.0.0.1:2148', ws: true } } },
  preview: { proxy: { '/ws': { target: 'ws://127.0.0.1:2148', ws: true } } }
});
