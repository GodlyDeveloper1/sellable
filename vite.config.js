import { defineConfig } from 'vite';
export default defineConfig({
  define: { 'process.env.NODE_DEBUG': 'false' },
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
});
