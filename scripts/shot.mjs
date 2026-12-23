// Headless screenshot via Chrome DevTools Protocol. Waits for a console line before capturing.
// Usage: node scripts/shot.mjs <url> <out.png> [waitForRegex] [timeoutMs]   (env SHOT_EVAL: JS evaluated before capture; SHOT_GPU=1: real GPU, much faster)
import { spawn, spawnSync } from 'node:child_process';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [url, out, waitFor = '\\[autotest\\] ready', timeout = '120000'] = process.argv.slice(2);
const CHROME = process.env.CHROME || (process.platform === 'win32' ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : '/opt/pw-browsers/chromium');
const port = 9300 + Math.floor(Math.random() * 500);
const profile = mkdtempSync(join(tmpdir(), 'shot-'));
const chrome = spawn(CHROME, [
  '--headless=new', ...(process.platform === 'linux' ? ['--no-sandbox', '--no-proxy-server'] : []), ...(process.env.SHOT_GPU ? ['--use-angle=d3d11', '--ignore-gpu-blocklist'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']), '--window-size=1280,720',
  `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, 'about:blank',
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// kills the browser with its whole process tree (GPU/renderer children survive a plain kill on Windows)
function finish(code) {
  try {
    if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(chrome.pid), '/T', '/F'], { stdio: 'ignore' });
    else chrome.kill('SIGKILL');
  } catch {}
  process.exit(code);
}
// hard limit for the whole run, so a hung capture never leaves the script waiting forever
setTimeout(() => { console.log('[shot] tempo total esgotado'); finish(2); }, Number(timeout) + 30000).unref();
let target;
for (let i = 0; i < 50 && !target; i++) {
  await sleep(200);
  try { target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page'); } catch {}
}
if (!target) { console.error('chrome não abriu'); finish(1); }

const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r));
let id = 0;
const pending = new Map();
const re = new RegExp(waitFor);
let resolveReady;
const ready = new Promise((r) => { resolveReady = r; });
ws.addEventListener('message', (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg.result); pending.delete(msg.id); }
  if (msg.method === 'Runtime.consoleAPICalled') {
    const text = msg.params.args.map((a) => a.value ?? a.description ?? '').join(' ');
    if (!/\[vite\]/.test(text)) console.log(`[${msg.params.type}] ${text.slice(0, 400)}`);
    if (re.test(text)) resolveReady();
  }
  if (msg.method === 'Runtime.exceptionThrown') console.log(`[exception] ${msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text}`);
});
const send = (method, params = {}, ms = 30000) => new Promise((resolve) => {
  const i = ++id;
  const timer = setTimeout(() => { pending.delete(i); console.log(`[shot] ${method} sem resposta em ${ms} ms`); resolve(null); }, ms);
  pending.set(i, (res) => { clearTimeout(timer); resolve(res); });
  ws.send(JSON.stringify({ id: i, method, params }));
});
await send('Runtime.enable');
await send('Page.enable');
await send('Page.navigate', { url });
const ok = await Promise.race([ready.then(() => true), sleep(Number(timeout)).then(() => false)]);
if (!ok) console.log('[shot] timeout esperando', waitFor);
await sleep(1500);
let savedCanvas = false;
// SHOT_EVAL="<js expression>": evaluated in the page before the capture; the result is printed (debugging)
if (process.env.SHOT_EVAL) {
  const r = await send('Runtime.evaluate', { expression: process.env.SHOT_EVAL, returnByValue: true, awaitPromise: true }, Number(process.env.SHOT_EVAL_MS || 300000));
  const v = r?.result?.value;
  savedCanvas = typeof v === 'string' && v.startsWith('data:image/png;base64,');
  // an expression that returns a PNG data URL (e.g. canvas.toDataURL()) replaces the page capture (canvas only)
  if (typeof v === 'string' && v.startsWith('data:image/png;base64,')) { writeFileSync(out, Buffer.from(v.slice(22), 'base64')); console.log('[eval] canvas salvo'); }
  else console.log('[eval]', JSON.stringify(v ?? r?.exceptionDetails?.exception?.description ?? r));
}
if (!savedCanvas) {
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  if (shot?.data) writeFileSync(out, Buffer.from(shot.data, 'base64'));
}
console.log(`[shot] ${out}`);
ws.close();
finish(0);
