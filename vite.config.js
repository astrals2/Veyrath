import { defineConfig } from 'vite';
import { compactarGlb } from './scripts/compactar-glb.mjs';

export default defineConfig({
  // design/blender holds the Blender sources and renders (temporary browser profiles crash the watcher); the game never reads it
  server: { host: true, port: 5179, strictPort: true, open: !process.env.CI && process.platform !== 'linux', watch: { ignored: ['**/design/blender/**'] } },
  plugins: [compactarGlb()],
  build: { chunkSizeWarningLimit: 2500, target: 'es2022' },
  esbuild: { target: 'es2022' },
  optimizeDeps: { esbuildOptions: { target: 'es2022' } },
});
