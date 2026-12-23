// Combat captures: loads the game once and runs named scenes from scripts/combat-scenes.js, one PNG each.
// Usage: node scripts/combat-shots.mjs <outDir> [scene,scene...] [--at x,z]   (dev server on 5179; `--list` prints the names)
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2), opt = (n) => { const i = args.indexOf(n); return i < 0 ? null : args.splice(i, 2)[1]; };
const at = opt('--at') || '-140,168', size = (opt('--size') || '1280x720').split('x').map(Number);
const list = args.includes('--list');
const [out = 'design/notes/capturas-combate', only] = args.filter((a) => a !== '--list');
const require = createRequire(import.meta.url);
let playwright;
try { playwright = require('playwright'); } catch { playwright = createRequire(`${process.execPath}/../../lib/node_modules/`)('playwright'); }
const browser = await playwright.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: size[0], height: size[1] } });
let errors = 0;
page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|vite|swiftshader/i.test(m.text())) { errors++; console.log(`[${m.type()}] ${m.text().slice(0, 400)}`); } });
page.on('pageerror', (e) => { errors++; console.log(`[exception] ${e.stack?.slice(0, 700)}`); });
const ready = page.waitForEvent('console', { predicate: (m) => /\[autotest\] ready/.test(m.text()), timeout: 90000 });
await page.goto(`http://localhost:5179/?autotest=0.1&mode=idle&at=${at}`);
await ready;
await page.addScriptTag({ content: readFileSync(new URL('./combat-scenes.js', import.meta.url), 'utf8') });
const names = await page.evaluate(() => Object.keys(window.__scenes));
if (list) console.log(names.join('\n'));
else {
  mkdirSync(out, { recursive: true });
  const wanted = only ? names.filter((n) => only.split(',').some((o) => (o.endsWith('*') ? n.startsWith(o.slice(0, -1)) : n === o))) : names;
  for (const n of wanted) {
    const t0 = Date.now();
    const r = await page.evaluate((name) => window.__runScene(name), n).catch((e) => ({ error: e.message }));
    if (r?.png) writeFileSync(join(out, `${n}.png`), Buffer.from(r.png.slice(22), 'base64'));
    else if (!r?.error) await page.screenshot({ path: join(out, `${n}.png`) });
    console.log(`${n} ${Date.now() - t0}ms ${r?.error ? `ERRO ${r.error}` : JSON.stringify(r?.info ?? '')}`);
    if (r?.error) errors++;
  }
}
await browser.close();
process.exit(errors ? 1 : 0);
