// T5-3 reconnect on a real server: refresh and tablet wake take the seat back without the form (T5-9: so does a new tab with the same nickname).
//   npx tsx tools/reconnect-check.ts [--out tools/out/reconnect-check]
// Own server (PORT 8796, random PIN) and own Vite; both stopped by PID at the end (8787 and 5173 are never touched).
// Student tab R1 + teacher over ws (admin) + teacher tab. Checks:
//   ① student refresh in the waiting screen → waiting screen again, same id, no form filled, still 1 student
//   ② student refresh at night → night again, same id
//   ③ tab hidden > WAKE_MS then shown → a new socket, same id, night still running
//   ④ Wi-Fi blip: a TCP proxy in front of the server cuts every socket (1006) and refuses for 2 s → backoff reconnect, same id
//   ⑤ teacher tab refresh → teacher desk again without the PIN
//   ⑥ T5-9: close the student tab at night, open a new tab (no token), type the same nickname → same id, night, one roster line
//   ⑦ T5-9: a tablet that died with its socket still open (a ws client that never answers ping) → a new tab with the same nickname
//      takes that seat within about NAME_PROBE_MS (no 10–20 s 'badName'), one roster line
//   console errors 0
import { pickTeam } from './lib/pickTeam.ts';
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { connect, createServer as tcpServer, type Socket } from 'node:net';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium, type Page } from 'playwright';
import { createServer, type ViteDevServer } from 'vite';
import WebSocket from 'ws';
import type { S2C } from '@sehwa/shared/protocol';
import { WAKE_MS } from '../client/src/net/index.ts';

const root = resolve(import.meta.dirname, '..');
const { values: args } = parseArgs({ options: { out: { type: 'string' } } });
const out = resolve(args.out ?? join(root, 'tools', 'out', 'reconnect-check'));
const PORT = 8796;
const pin = String(100000 + (randomBytes(3).readUIntBE(0, 3) % 900000));
const PROXY = 8797;   // the browser talks to the server through this, so the tool can cut the line like a Wi-Fi blip
const serverUrl = `ws://127.0.0.1:${PROXY}`;
let proxyDown = false;
const pipes = new Set<Socket>();
const proxy = tcpServer(c => {
  if (proxyDown) { c.destroy(); return; }
  const u = connect(PORT, '127.0.0.1');
  pipes.add(c); pipes.add(u);
  const end = () => { c.destroy(); u.destroy(); pipes.delete(c); pipes.delete(u); };
  c.on('error', end); u.on('error', end); c.on('close', end); u.on('close', end);
  c.pipe(u); u.pipe(c);
});
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const results: string[] = [];
const check = (ok: boolean, what: string) => { const l = `${ok ? 'PASS' : 'FAIL'} ${what}`; results.push(l); console.log(l); };
const portUp = (port: number) => new Promise<boolean>(res => { const s = connect(port, '127.0.0.1').once('connect', () => { s.destroy(); res(true); }).once('error', () => res(false)); });
async function until(fn: () => Promise<boolean> | boolean, ms: number) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { if (await fn()) return true; await sleep(200); }
  return false;
}
const kill = (p?: ChildProcess) => { if (p?.pid !== undefined) spawnSync('taskkill', ['/pid', String(p.pid), '/T', '/F'], { stdio: 'ignore' }); };
const nightActive = (p: Page) => p.evaluate(`!!window.__sehwa?.night?.active`) as Promise<boolean>;

mkdirSync(out, { recursive: true });
if (await portUp(PORT) || await portUp(PROXY)) throw Error(`port ${PORT} or ${PROXY} already in use`);
await new Promise<void>(r => proxy.listen(PROXY, '127.0.0.1', () => r()));
let game: ChildProcess | undefined, vite: ViteDevServer | undefined, ws: WebSocket | undefined;
let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
const errors: string[] = [];
try {
  game = spawn(process.execPath, [...process.execArgv, 'server/src/index.ts'], { cwd: root, stdio: 'ignore', env: { ...process.env, PORT: String(PORT), TEACHER_PIN: pin } });
  if (!(await until(() => portUp(PORT), 15000))) throw Error('game server did not start');
  vite = await createServer({ root: join(root, 'client'), server: { host: '127.0.0.1', port: 5192, strictPort: false, hmr: false, watch: null } });
  await vite.listen();
  const addr = vite.httpServer!.address();
  if (!addr || typeof addr === 'string') throw Error('vite did not start');
  const base = `http://127.0.0.1:${addr.port}/`;

  ws = new WebSocket(`ws://127.0.0.1:${PORT}`);   // the teacher's admin line goes around the proxy
  await new Promise<void>((res, rej) => { ws!.once('open', () => res()); ws!.once('error', rej); });
  const tmsgs: S2C[] = [];
  ws.on('message', d => tmsgs.push(JSON.parse(String(d)) as S2C));
  ws.send(JSON.stringify({ t: 'hello', name: '', role: 'teacher', pin }));
  if (!(await until(() => tmsgs.some(m => m.t === 'welcome'), 5000))) throw Error('teacher welcome');
  const admin = (cmd: string) => ws!.send(JSON.stringify({ t: 'admin', cmd }));
  const students = () => {
    const r = [...tmsgs].reverse().find(m => m.t === 'roster') as Extract<S2C, { t: 'roster' }> | undefined;
    return r?.players ?? [];
  };

  browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--hide-scrollbars'] });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  await ctx.route('**/config.json*', async route => { const r = await route.fetch(); await route.fulfill({ response: r, json: { ...await r.json(), serverUrl } }); });
  const page = await ctx.newPage();
  const welcomes: number[] = [];
  let sockets = 0;
  page.on('websocket', s => {
    if (!s.url().startsWith(serverUrl)) return;
    sockets++;
    s.on('framereceived', ({ payload }) => { const m = JSON.parse(String(payload)) as S2C; if (m.t === 'welcome') welcomes.push(m.you); });
  });
  // the browser logs each refused retry during the blip (④) itself: those are the test, not app errors
  page.on('console', m => { if (m.type() === 'error' && !(proxyDown || m.text().includes(`:${PROXY}/' failed: Error during WebSocket handshake`))) errors.push(`R1: ${m.text()}`); });
  page.on('pageerror', e => errors.push(`R1: ${String(e)}`));

  await page.goto(`${base}?mode=lobby&debug=1`);
  await page.fill('[name=nickname]', 'R1');
  await page.click('form .key');
  await page.waitForSelector('.wait2d');
  const id = welcomes.at(-1)!;

  // ① refresh while waiting
  await page.reload();
  const back1 = await until(async () => (await page.locator('.wait2d').count()) > 0, 10000);
  await sleep(500);
  check(back1 && welcomes.at(-1) === id && students().length === 1,
    `① refresh in the waiting screen → waiting screen, same id (${welcomes.join(',')}), students on server ${students().length}`);
  await page.screenshot({ path: join(out, '1-wait-refresh.png') });

  await pickTeam(page, 1);
  await sleep(300);
  admin('start');
  if (!(await until(() => nightActive(page), 60000))) throw Error('night did not start');
  await sleep(1000);

  // ② refresh at night
  const w2 = welcomes.length;
  await page.reload();
  const back2 = await until(() => nightActive(page), 20000);
  check(back2 && welcomes.length > w2 && welcomes.at(-1) === id && students().length === 1, `② refresh at night → night again, same id, students ${students().length}`);
  await sleep(1000);
  await page.screenshot({ path: join(out, '2-night-refresh.png') });

  // ③ hidden longer than WAKE_MS, then shown (tablet sleep): the page drops the socket and reconnects now
  const s3 = sockets, w3 = welcomes.length;
  await page.evaluate(`Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange'))`);
  await sleep(WAKE_MS + 500);
  await page.evaluate(`Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange'))`);
  const back3 = await until(() => welcomes.length > w3, 5000);
  await sleep(500);
  check(back3 && sockets > s3 && welcomes.at(-1) === id && (await nightActive(page)) && students().length === 1,
    `③ wake after ${WAKE_MS + 500} ms hidden → new socket (${sockets - s3}), same id, night active, students ${students().length}`);

  // ④ Wi-Fi blip: cut every socket, refuse new ones for 2 s
  const w4 = welcomes.length;
  proxyDown = true;
  for (const p of [...pipes]) p.destroy();
  await sleep(2000);
  proxyDown = false;
  const back4 = await until(() => welcomes.length > w4, 15000);
  await sleep(500);
  check(back4 && welcomes.at(-1) === id && (await nightActive(page)) && students().length === 1,
    `④ Wi-Fi blip (all sockets cut, 2 s down) → welcome again (${welcomes.length - w4}), same id, night active`);

  // ⑥ T5-9: tab closed at night, a new tab (own sessionStorage, no token) and the same nickname → the same seat, no second roster line
  await page.close();
  await until(() => students().some(p => p.name === 'R1' && p.state === 'asleep'), 5000);
  const np = await ctx.newPage();
  const welcomes6: number[] = [];
  np.on('websocket', s => {
    if (!s.url().startsWith(serverUrl)) return;
    s.on('framereceived', ({ payload }) => { const m = JSON.parse(String(payload)) as S2C; if (m.t === 'welcome') welcomes6.push(m.you); });
  });
  np.on('console', m => { if (m.type() === 'error') errors.push(`R1b: ${m.text()}`); });
  np.on('pageerror', e => errors.push(`R1b: ${String(e)}`));
  await np.goto(`${base}?mode=lobby&debug=1`);
  await np.fill('[name=nickname]', 'R1');
  await np.click('form .key');
  const back6 = await until(() => nightActive(np), 20000);
  await sleep(500);
  const lines6 = students().filter(p => p.name === 'R1').length;
  check(back6 && welcomes6.at(-1) === id && students().length === 1 && lines6 === 1,
    `⑥ tab closed at night → new tab, same nickname → same id (${welcomes6.join(',')}), night active, students ${students().length}, roster lines for R1 ${lines6}`);
  await np.screenshot({ path: join(out, '6-new-tab-same-name.png') });

  // ⑦ T5-9: the old tablet's socket is half-open (never answers ping) → the server pings it, waits NAME_PROBE_MS and gives the seat to the new tab
  const dead = new WebSocket(`ws://127.0.0.1:${PORT}`, { autoPong: false });
  const dmsgs: S2C[] = [];
  let deadClosed = false;
  dead.on('message', d => dmsgs.push(JSON.parse(String(d)) as S2C));
  dead.on('close', () => { deadClosed = true; });
  dead.on('error', () => { /* cut by the server */ });
  await new Promise<void>((res, rej) => { dead.once('open', () => res()); dead.once('error', rej); });
  dead.send(JSON.stringify({ t: 'hello', name: 'R2', role: 'student' }));
  if (!(await until(() => dmsgs.some(m => m.t === 'welcome'), 5000))) throw Error('R2 welcome');
  const id7 = (dmsgs.find(m => m.t === 'welcome') as Extract<S2C, { t: 'welcome' }>).you;
  dead.removeAllListeners('message');   // the dead tablet reads nothing more (it still holds the socket)
  const tp7 = await ctx.newPage();
  const welcomes7: number[] = [];
  const errs7: string[] = [];
  tp7.on('websocket', s => {
    if (!s.url().startsWith(serverUrl)) return;
    s.on('framereceived', ({ payload }) => { const m = JSON.parse(String(payload)) as S2C; if (m.t === 'welcome') welcomes7.push(m.you); if (m.t === 'error') errs7.push(m.code); });
  });
  tp7.on('console', m => { if (m.type() === 'error') errors.push(`R2: ${m.text()}`); });
  tp7.on('pageerror', e => errors.push(`R2: ${String(e)}`));
  await tp7.goto(`${base}?mode=lobby&debug=1`);
  await tp7.fill('[name=nickname]', 'R2');
  const t7 = Date.now();
  await tp7.click('form .key');
  const back7 = await until(() => welcomes7.length > 0, 8000);
  const ms7 = Date.now() - t7;
  await until(() => nightActive(tp7), 15000);
  await sleep(500);
  const lines7 = students().filter(p => p.name === 'R2').length;
  check(back7 && welcomes7.at(-1) === id7 && errs7.length === 0 && deadClosed && lines7 === 1 && students().length === 2 && ms7 < 5000,
    `⑦ half-open old socket + new tab same nickname → same id (${id7}→${welcomes7.join(',')}) in ${ms7} ms, old socket cut ${deadClosed}, errors ${errs7.join(',') || 0}, roster lines for R2 ${lines7}`);
  await tp7.screenshot({ path: join(out, '7-half-open-same-name.png') });
  await tp7.close();

  // ⑤ teacher tab refresh: no PIN again
  const tp = await ctx.newPage();
  tp.on('console', m => { if (m.type() === 'error') errors.push(`T: ${m.text()}`); });
  tp.on('pageerror', e => errors.push(`T: ${String(e)}`));
  // a teacher page in its own tab storage (a new page in the same context has its own sessionStorage)
  await tp.goto(`${base}?mode=teacher`);
  await tp.fill('[name=pin]', pin);
  await tp.click('form .key');
  await tp.waitForSelector('.desk');
  await tp.reload();
  const back5 = await until(async () => (await tp.locator('.desk').count()) > 0, 10000);
  const pinEmpty = await tp.locator('[name=pin]').count() === 0;
  check(back5 && pinEmpty, `⑤ teacher refresh → teacher desk without typing the PIN`);
  await tp.screenshot({ path: join(out, '5-teacher-refresh.png') });

  check(errors.length === 0, `console errors ${errors.length}${errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''}`);
  admin('end');
} catch (e) {
  check(false, `run: ${String(e)}`);
} finally {
  writeFileSync(join(out, 'result.txt'), results.join('\n') + '\n');
  try { ws?.close(); } catch { /* */ }
  await browser?.close().catch(() => {});
  await vite?.close().catch(() => {});
  kill(game);
  proxy.close();
}
process.exit(results.every(r => r.startsWith('PASS')) ? 0 : 1);
