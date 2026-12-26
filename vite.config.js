import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import { compactarGlb } from './scripts/compactar-glb.mjs';

/** The name of the game in the page, before any code runs, from the same place as the title screen (SCHEMA §51). */
const titulo = () => ({
  name: 'titulo',
  transformIndexHtml(html) {
    const T = JSON.parse(readFileSync(new URL('./design/ui/hud.json', import.meta.url), 'utf8')).titulo || {};
    return html.replaceAll('%NOME%', T.nome || 'GameNew').replaceAll('%SUB%', T.sub || '');
  },
});

export default defineConfig({
  // design/blender holds the Blender sources and renders (temporary browser profiles crash the watcher); the game never reads it
  server: { host: true, port: 5179, strictPort: true, open: !process.env.CI && process.platform !== 'linux', watch: { ignored: ['**/design/blender/**'] } },
  plugins: [titulo(), compactarGlb()],
  build: { chunkSizeWarningLimit: 2500, target: 'es2022' },
  esbuild: { target: 'es2022' },
  optimizeDeps: { esbuildOptions: { target: 'es2022' } },
});
