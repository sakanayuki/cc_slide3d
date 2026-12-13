import { defineConfig } from 'vite';

// 相対パスでビルドするので GitHub Pages のサブパス (/<repo>/) でもそのまま動く
export default defineConfig({
  base: './',
  build: { target: 'es2022', chunkSizeWarningLimit: 800 }, // three.js 込みの単一バンドル
});
