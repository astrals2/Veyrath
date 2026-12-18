import { defineConfig } from 'vite';

export default defineConfig({
  server: { host: true, port: 5179, strictPort: true, open: true },
  build: { chunkSizeWarningLimit: 2500, target: 'es2022' },
  esbuild: { target: 'es2022' },
  optimizeDeps: { esbuildOptions: { target: 'es2022' } },
});
