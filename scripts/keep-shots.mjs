// Copies combat captures to design/notes/capturas-combate as light JPGs named by date and theme:
// node scripts/keep-shots.mjs <folder> <date> scene=theme ...
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
const [from, date, ...pairs] = process.argv.slice(2), out = 'design/notes/capturas-combate';
let playwright;
try { playwright = createRequire(import.meta.url)('playwright'); } catch { playwright = createRequire(`${process.execPath}/../../lib/node_modules/`)('playwright'); }
const browser = await playwright.chromium.launch(), page = await browser.newPage();
mkdirSync(out, { recursive: true });
for (const p of pairs) {
  const [scene, theme = scene] = p.split('=');
  const url = await page.evaluate(async (b64) => {
    const im = new Image(); im.src = `data:image/png;base64,${b64}`; await im.decode();
    const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; c.getContext('2d').drawImage(im, 0, 0);
    return c.toDataURL('image/jpeg', 0.82);
  }, readFileSync(join(from, `${scene}.png`)).toString('base64'));
  writeFileSync(join(out, `${date}-${theme}.jpg`), Buffer.from(url.slice(23), 'base64'));
}
await browser.close();
