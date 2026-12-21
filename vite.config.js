import { defineConfig } from 'vite';

export default defineConfig({
  // design/blender holds Astra's sources and renders (temporary browser profiles crash the watcher); the game never reads it
  server: { host: true, port: 5179, strictPort: true, open: true, watch: { ignored: ['**/design/blender/**'] } },
  build: { chunkSizeWarningLimit: 2500, target: 'es2022' },
  esbuild: { target: 'es2022' },
  optimizeDeps: { esbuildOptions: { target: 'es2022' } },
});
