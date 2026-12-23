// Chrome headless por DevTools Protocol, uma página aberta para vários comandos. Sem dependências.
// const nav = await abrir(url); await nav.eval('js'); nav.fechar();
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CHROME = process.env.CHROME || (process.platform === 'win32' ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : '/opt/pw-browsers/chromium');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function abrir(url, { espera = /\[autotest\] ready/, limite = 120000, largura = 640, altura = 640, log = false } = {}) {
  const perfil = mkdtempSync(join(tmpdir(), 'anim-'));
  const chrome = spawn(CHROME, ['--headless=new', ...(process.platform === 'linux' ? ['--no-sandbox', '--no-proxy-server'] : []),
    ...(process.env.SHOT_GPU ? ['--use-angle=d3d11', '--ignore-gpu-blocklist'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']),
    `--window-size=${largura},${altura}`, '--remote-debugging-port=0', `--user-data-dir=${perfil}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const mata = () => chrome.kill('SIGKILL'); // nada de navegador esquecido quando o script é interrompido
  process.once('exit', mata);
  for (const sinal of ['SIGTERM', 'SIGINT']) process.once(sinal, () => process.exit(1));
  const porta = await new Promise((ok, no) => {
    let s = '';
    chrome.stderr.on('data', (d) => { s += d; const m = /ws:\/\/127\.0\.0\.1:(\d+)/.exec(s); if (m) ok(m[1]); });
    chrome.on('exit', () => no(new Error('o Chrome não abriu')));
  });
  const alvo = (await (await fetch(`http://127.0.0.1:${porta}/json`)).json()).find((t) => t.type === 'page');
  const ws = new WebSocket(alvo.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener('open', r));
  let id = 0, pronto;
  const espera1 = new Promise((r) => { pronto = r; }), pend = new Map();
  ws.addEventListener('message', (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pend.has(m.id)) { pend.get(m.id)(m.result ?? { erro: m.error }); pend.delete(m.id); }
    if (m.method === 'Runtime.consoleAPICalled') {
      const txt = m.params.args.map((a) => a.value ?? a.description ?? '').join(' ');
      if (log || m.params.type === 'error' || m.params.type === 'warning' && /design/.test(txt)) console.log(`[${m.params.type}] ${txt.slice(0, 400)}`);
      if (espera.test(txt)) pronto();
    }
    if (m.method === 'Runtime.exceptionThrown') console.log('[exceção]', m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
  });
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  await send('Runtime.enable'); await send('Page.enable'); await send('Page.navigate', { url });
  if (!(await Promise.race([espera1.then(() => true), sleep(limite).then(() => false)]))) throw new Error('o jogo não carregou a tempo');
  const fechar = () => { ws.close(); chrome.kill('SIGKILL'); setTimeout(() => { try { rmSync(perfil, { recursive: true, force: true }); } catch {} }, 300); };
  return {
    fechar, send,
    async eval(expression) {
      const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      return r.result?.value;
    },
  };
}
export const URL_LAB = `${process.env.ANIM_URL || 'http://localhost:5179'}/?autotest=0.1&mode=idle`;
