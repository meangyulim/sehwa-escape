// T3-21c: the day cut on real screens. Test-port server + local Vite + 1 teacher + 2 students (real WebSocket).
//   npx tsx tools/intro-cut-check.ts [--out DIR] [--port 8799]
// Checks: 4 cut scenes captured (tools/out/intro-cut/), caption time gap between the two tabs (<= 0.5s),
// fps during the cut, time to build the 3D after the start signal (<= 3s), night hints, console errors 0.
// The local test server gets a random throwaway pin per run (TEACHER_PIN in the environment is ignored).
import { startAll } from './lib/desk.ts';
import { pickTeam } from './lib/pickTeam.ts';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { connect } from 'node:net';
import { resolve, join } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium, type Page } from 'playwright';
import { createServer, type ViteDevServer } from 'vite';
import type { S2C } from '@sehwa/shared/protocol';
import { RULES } from '@sehwa/shared/constants';
import lines from '../data/lines.json' with { type: 'json' };

const root = resolve(import.meta.dirname, '..');
const { values: args } = parseArgs({ options: { out: { type: 'string' }, port: { type: 'string' }, noshots: { type: 'boolean' } } });
// --noshots: no screenshots during the cut (a screenshot stalls the shared GPU process), so fps and caption timing are clean.
const shots = !args.noshots;
const out = resolve(args.out ?? join(root, 'tools', 'out', args.noshots ? 'intro-cut-measure' : 'intro-cut'));
const port = Number(args.port ?? 8799);
if (port === 8787) throw Error('Do not use the production port');
const pin = randomBytes(6).toString('hex');
const server = new URL(`ws://127.0.0.1:${port}`);
const base = new URL('http://127.0.0.1:5173/');
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const ui = lines.ui as { dismissal: string; nightHints: string[] };
const chaser = lines.chaser as { dayHum: string[]; dayRun: string[] };
const results: string[] = [];
const check = (ok: boolean, what: string) => { const l = `${ok ? 'PASS' : 'FAIL'} ${what}`; results.push(l); console.log(l); };

let vite: ViteDevServer | undefined;
let game: ReturnType<typeof spawn> | undefined;
const portUp = (p: number) => new Promise<boolean>(res => {
  const s = connect(p, '127.0.0.1').once('connect', () => { s.destroy(); res(true); }).once('error', () => res(false));
});
async function ensureServers() {
  if (await portUp(port)) throw Error(`Port ${port} already in use`);
  game = spawn(process.execPath, [...process.execArgv, 'server/src/index.ts'], {
    cwd: root, stdio: 'inherit', env: { ...process.env, PORT: String(port), TEACHER_PIN: pin },
  });
  process.once('exit', () => game?.kill());
  for (let i = 0; i < 75 && game.exitCode === null && !(await portUp(port)); i++) await sleep(200);
  if (game.exitCode !== null) throw Error('Test game server did not start');
  vite = await createServer({ root: join(root, 'client'), server: { host: '127.0.0.1', port: 5199, strictPort: false, hmr: false, watch: null } });
  await vite.listen();
  const a = vite.httpServer?.address();
  if (!a || typeof a === 'string') throw Error('Vite did not start');
  base.port = String(a.port);
}

const errors: Record<string, string[]> = {};
let roomCode = '';
const intro: Record<string, Extract<S2C, { t: 'intro' }>> = {};
function watch(page: Page, name: string): Page {
  errors[name] = [];
  page.on('console', m => { if (m.type() === 'error') errors[name]!.push(m.text()); });
  page.on('pageerror', e => errors[name]!.push(String(e)));
  page.on('websocket', socket => {
    if (socket.url() !== server.href) return;
    socket.on('framereceived', ({ payload }) => {
      const m = JSON.parse(payload.toString()) as S2C;
      if (m.t === 'intro') intro[name] = m;
      if (m.t === 'welcome' && name === 'teacher') roomCode = m.room;
      if (m.t === 'error') errors[name]!.push('server error ' + m.code);
    });
  });
  return page;
}

// In-page recorder: caption / hint / stage class changes, phase frames, rAF stamps. Epoch ms so tabs can be compared.
const recorder = () => {
  const w = window as unknown as { __rec: { cap: [number, string][]; hint: [number, string][]; cls: [number, string][]; phase: [number, string][]; raf: number[]; coach: number } };
  const rec = w.__rec = { cap: [], hint: [], cls: [], phase: [], raf: [], coach: 0 };
  const Native = window.WebSocket;
  window.WebSocket = class extends Native {
    constructor(url: string | URL, protocols?: string | string[]) {
      super(url, protocols);
      this.addEventListener('message', ev => {
        try { const m = JSON.parse(String(ev.data)); if (m.t === 'phase') rec.phase.push([Date.now(), m.phase]); } catch { /* binary */ }
      });
    }
  } as typeof WebSocket;
  let cap = '', hint = '', cls = '';
  setInterval(() => {
    const now = Date.now();
    const c = document.querySelector('.caption')?.textContent ?? '', h = document.querySelector('.hint')?.textContent ?? '';
    const k = document.querySelector('main.stage')?.className ?? '';
    if (c !== cap) { cap = c; rec.cap.push([now, c]); }
    if (h !== hint) { hint = h; rec.hint.push([now, h]); }
    if (!rec.coach && document.querySelector('.coach.on')) rec.coach = now;
    if (k !== cls) { cls = k; rec.cls.push([now, k]); }
  }, 10);
  const loop = () => { rec.raf.push(performance.timeOrigin + performance.now()); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
};
type Rec = { cap: [number, string][]; hint: [number, string][]; cls: [number, string][]; phase: [number, string][]; raf: number[]; coach: number };
const getRec = (p: Page) => p.evaluate(() => (window as unknown as { __rec: Rec }).__rec);

mkdirSync(out, { recursive: true });
let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
try {
  await ensureServers();
  browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--hide-scrollbars'] });
  const newTab = async (name: string, query: string) => {
    const page = watch(await browser!.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 }), name);
    await page.addInitScript(`window.__name = f => f; (${recorder})();`);
    await page.route('**/config.json*', async route => {
      const response = await route.fetch();
      await route.fulfill({ response, json: { ...await response.json(), serverUrl: server.href } });
    });
    await page.goto(new URL(query, base).href);
    return page;
  };
  const teacher = await newTab('teacher', '?teacher=1');
  await teacher.fill('[name=pin]', pin);
  await teacher.click('form .key');
  await teacher.waitForSelector('.desk');
  const room = roomCode;  // students no longer type a room code
  if (!room) throw Error('Teacher welcome with room code not seen');
  const enter = async (name: string) => {
    const page = await newTab(name, '?mode=lobby&debug=1');
    await page.fill('[name=nickname]', name);
    await page.click('form .key');
    await page.waitForSelector('.wait2d');
    return page;
  };
  const A = await enter('A');
  const B = await enter('B');
  await sleep(800);
  await A.screenshot({ path: join(out, 'wait-A.png') });
  for (const p of [A, B]) {   // students pick team 1 on their own waiting screen (P-26)
    await pickTeam(p, 1);
    await sleep(400);
  }
  const tStart = Date.now();
  await startAll(teacher);
  for (let i = 0; i < 100 && !(intro.A && intro.B); i++) await sleep(100);
  check(!!(intro.A && intro.B), 'both students got the intro message');
  const at = intro.A!.at;
  const waitSec = async (sec: number) => { const d = at + sec * 1000 - Date.now(); if (d > 0) await sleep(d); };

  // four scenes (STYLE 1-1: board / front door with the chaser / dusk window / desk). Only tab A is captured so B measures fps undisturbed.
  // T3-21d: the screen is black until the shaders are compiled (~3.3s here), so the board is taken at 3.9 (the camera leaves it at 4.2).
  //  flow.seek pins the cut clock to the scene's second right before the shot (a screenshot stalls the GPU process and the clock drifts).
  const scenes: [string, number][] = [['1-board', 3.9], ['2-door-chaser', 7.4], ['3-dusk-window', 13], ['4-desk', 18.3]];
  for (const [name, sec] of scenes) {
    await waitSec(sec);
    if (!shots) continue;
    await A.evaluate(s => (window as unknown as { __sehwa: { flow: { seek(s: number): void } } }).__sehwa.flow.seek(s), sec);
    await sleep(150);
    await A.screenshot({ path: join(out, `${name}.png`) });
  }
  // Wait for night (phase playing) and the first hint.
  await waitSec(RULES.INTRO_S);
  const recA0 = await getRec(A), recB0 = await getRec(B);
  const night = async (r: () => Promise<Rec>) => (await r()).phase.find(p => p[1] === 'playing');
  for (let i = 0; i < 100 && !(await night(() => getRec(A)) && await night(() => getRec(B))); i++) await sleep(200);
  await sleep(1500);
  if (shots) { await A.screenshot({ path: join(out, '5-night-A.png') }); await B.screenshot({ path: join(out, '5-night-B.png') }); }
  void recA0; void recB0;
  // Hint 2: walk a little on A.
  await A.bringToFront();
  const pos0 = await A.evaluate(() => { const d = (window as unknown as { __sehwa: { player: { pos: { x: number; z: number } } } }).__sehwa; return [d.player.pos.x, d.player.pos.z]; });
  console.log('A pos before W: ' + JSON.stringify(pos0));
  const where = () => A.evaluate(() => { const d = (window as unknown as { __sehwa: { player: { pos: { x: number; z: number }; yaw: number } } }).__sehwa; return [+d.player.pos.x.toFixed(2), +d.player.pos.z.toFixed(2), +d.player.yaw.toFixed(2)]; });
  const hint1 = async () => (await getRec(A)).hint.some(h => h[1] === ui.nightHints[1]);
  for (const key of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyW']) {
    if (await hint1()) break;
    const before = await where();
    await A.keyboard.down(key); await sleep(700);
    console.log('  input.kbY/kbX while down: ' + JSON.stringify(await A.evaluate(() => { const d = (window as unknown as { __sehwa: { input: { kbX: number; kbY: number } } }).__sehwa; return [d.input.kbX, d.input.kbY]; })));
    await sleep(800); await A.keyboard.up(key);
    await A.evaluate(() => { const d = (window as unknown as { __sehwa: { input: { addLook(x: number, y: number): void } } }).__sehwa; let n = 0; const t = setInterval(() => { d.input.addLook(.05, 0); if (++n > 40) clearInterval(t); }, 20); }); await sleep(900);      // the practice wants both (T5-109)
    console.log(`A key ${key}: ${JSON.stringify(before)} -> ${JSON.stringify(await where())}`);
  }
  if (!(await hint1())) {   // drag to turn (no pointer lock in headless)
    const box = (await A.locator('canvas').first().boundingBox())!;
    await A.mouse.move(box.width * .5, box.height * .5); await A.mouse.down();
    for (let i = 1; i <= 12; i++) await A.mouse.move(box.width * .5 - i * 24, box.height * .5);
    await A.mouse.up();
    console.log(`A after drag: ${JSON.stringify(await where())}`);
  }
  await B.bringToFront();
  const wb = () => B.evaluate(() => { const d = (window as unknown as { __sehwa: { player: { pos: { x: number; z: number } } } }).__sehwa; return [+d.player.pos.x.toFixed(2), +d.player.pos.z.toFixed(2)]; });
  for (const key of ['KeyW', 'KeyA', 'KeyS', 'KeyD']) {
    const before = await wb();
    await B.keyboard.down(key); await sleep(1200); await B.keyboard.up(key);
    console.log(`B key ${key}: ${JSON.stringify(before)} -> ${JSON.stringify(await wb())}`);
  }
  await sleep(600);
  if (shots) await A.screenshot({ path: join(out, '6-night-hint2.png') });
  const ra = await getRec(A), rb = await getRec(B);
  console.log('hints A: ' + JSON.stringify(ra.hint.map(c => [((c[0] - at) / 1000).toFixed(1), c[1]])));
  console.log('player A: ' + JSON.stringify(await A.evaluate(() => { const d = (window as unknown as { __sehwa: { player: { pos: { x: number; z: number }; yaw: number }; night: { active: boolean } } }).__sehwa; return { x: d.player.pos.x, z: d.player.pos.z, yaw: d.player.yaw, active: d.night.active }; })));

  // ---- checks ----
  for (const [n, r] of [['A', ra], ['B', rb]] as const) {
    const introAt = r.phase.find(p => p[1] === 'intro')?.[0];
    const black = r.cls.find(c => c[1].includes('blackout'))?.[0];
    const build = introAt && black ? (black - introAt) / 1000 : NaN;
    console.log(`3D build ${n}: ${build.toFixed(2)}s (phase intro -> cut start)`);
    check(build <= 3, `3D build time ${n} ${build.toFixed(2)}s (<= 3s)`);
  }
  console.log('stage class A: ' + JSON.stringify(ra.cls.map(c => [((c[0] - at) / 1000).toFixed(1), c[1]])) + ' phase: ' + JSON.stringify(ra.phase.map(c => [((c[0] - at) / 1000).toFixed(1), c[1]])));
  console.log('captions A: ' + JSON.stringify(ra.cap.map(c => [((c[0] - at) / 1000).toFixed(1), c[1]])));
  const expect = [ui.dismissal, chaser.dayHum[0]!, chaser.dayHum[1]!, chaser.dayRun[0]!, chaser.dayHum[2]!];
  const firstSeen = (r: Rec, text: string) => r.cap.find(c => c[1] === text)?.[0];
  for (const text of expect) {
    const a = firstSeen(ra, text), b = firstSeen(rb, text);
    if (a === undefined || b === undefined) { check(false, `caption "${text}" seen on both (A ${a !== undefined}, B ${b !== undefined})`); continue; }
    const t = ((a - at) / 1000).toFixed(2);
    check(Math.abs(a - b) <= 500, `caption "${text}" A-B gap ${Math.abs(a - b)}ms (<= 500), at cut ${t}s`);
  }
  // fps during the cut on tab B (sec 2..19 of the cut), 2 tabs rendering at once
  for (const [n, r] of [['B', rb], ['A', ra]] as const) {
    const f = r.raf.filter(t => t >= at + 2000 && t <= at + 19000);
    const dts = f.slice(1).map((t, i) => t - f[i]!).sort((x, y) => x - y);
    const fps = f.length / 17;
    const med = dts[Math.floor(dts.length / 2)] ?? NaN, p95 = dts[Math.floor(dts.length * .95)] ?? NaN;
    console.log(`fps ${n}: avg ${fps.toFixed(1)}, median dt ${med.toFixed(1)}ms, p95 dt ${p95.toFixed(1)}ms, frames ${f.length}${n === 'A' ? ' (screenshots interfere)' : ''}`);
    const gaps = f.slice(1).map((t, i) => [((f[i]! - at) / 1000).toFixed(1), Math.round(t - f[i]!)] as const).filter(g => g[1] > 100);
    console.log(`  gaps >100ms on ${n} (cut s, ms): ${JSON.stringify(gaps)}`);
    if (n === 'B') check(fps >= 30, `cut fps on B avg ${fps.toFixed(1)} (>= 30), median ${med.toFixed(1)}ms p95 ${p95.toFixed(1)}ms`);
  }
  for (const [n, r] of [['A', ra], ['B', rb]] as const) {
    check(r.coach > 0, `${n} shows the practice when the night opens (T5-109)` + (r.coach > 0 ? ` (+${((r.coach - at) / 1000).toFixed(1)}s from cut start)` : ''));
  }
  check(!!ra.hint.find(h => h[1] === ui.nightHints[1]), 'A shows nightHints[1] after walking and looking around');
  writeFileSync(join(out, 'raw.json'), JSON.stringify({ at, tStart, A: { ...ra, raf: ra.raf.length }, B: { ...rb, raf: rb.raf.length } }, null, 1));
  check(Object.values(errors).every(e => e.length === 0), `console errors 0 (${JSON.stringify(Object.fromEntries(Object.entries(errors).filter(([, e]) => e.length)))})`);
  if (results.some(r => r.startsWith('FAIL'))) process.exitCode = 1;
} catch (e) {
  check(false, String(e).replaceAll(pin, '[redacted]'));
  process.exitCode = 1;
} finally {
  writeFileSync(join(out, 'result.txt'), results.join('\n') + '\n');
  await browser?.close();
  await vite?.close();
  game?.kill();
}
