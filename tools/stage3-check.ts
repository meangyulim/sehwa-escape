// T3-9 stage 3 automatic check. Writes tools/out/stage3-check/{results.json,report.md}.
// TEACHER_PIN is generated here per run and passed to the child server through the environment only (never printed).
// npx tsx tools/stage3-check.ts [--steps walk,chase,load] [--minutes 15] [--port 18787] [--vite-port 15173] [--out DIR] [--watch]
//   --watch: during load a second teacher connection spectates (C watch, T3-16), switching target every 20 s
//   walk  : (1) 5F -> B1 on foot with the real PlayerController (demo mode, no server), stuck = 0
//   chase : (2) local server, two browser students, chaser follows a fleeing student across floors via stairs
//   load  : (3) 30 bots + 2 browser students for N minutes of night, tick avg/max from the server's own stats lines
// (4) console errors are collected from every page of every step. Only the processes started here are stopped.
import { startAll } from './lib/desk.ts';
import { pickTeam } from './lib/pickTeam.ts';
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { cpus, loadavg } from 'node:os';
import { resolve, join } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium, type Browser, type Page } from 'playwright';
import { createServer, type ViteDevServer } from 'vite';
import { CHASER_STATE, type S2C } from '@sehwa/shared/protocol';
import building from '../data/building.json' with { type: 'json' };
import { buildLayout, findPath } from '../shared/layout.ts';
import type { BuildingDef, FloorId } from '../shared/types.ts';

const root = resolve(import.meta.dirname, '..');
const { values: args } = parseArgs({ options: {
  watch: { type: 'boolean' }, steps: { type: 'string' }, minutes: { type: 'string' }, port: { type: 'string' }, 'vite-port': { type: 'string' }, out: { type: 'string' },
} });
const steps = (args.steps ?? 'walk,chase,load').split(',');
const minutes = Number(args.minutes ?? 15);
const port = Number(args.port ?? 18787);
const vitePort = Number(args['vite-port'] ?? 15173);
const out = resolve(args.out ?? join(root, 'tools', 'out', 'stage3-check'));
mkdirSync(out, { recursive: true });
const pin = randomBytes(6).toString('hex');
const sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
const layout = buildLayout(building as unknown as BuildingDef);
const redact = (s: string) => s.replaceAll(pin, '[pin]');
const FLOORS: FloorId[] = ['6F', '5F', '4F', '3F', '2F', '1F', 'B1'];
const stairRect = (f: FloorId) => layout.floors.find(x => x.id === f)!.stairs[0]!;
const park = (f: FloorId) => { const r = stairRect(f); return { floor: f, pos: { x: (r.x0 + r.x1) / 2, z: 0 } }; };
const stairSpot = (f: FloorId) => { const r = stairRect(f); return { floor: f, pos: { x: (r.x0 + r.x1) / 2, z: r.z1 - 1.0 } }; };

const resultsPath = join(out, 'results.json');
type Json = Record<string, unknown>;
const results: Json = existsSync(resultsPath) ? JSON.parse(readFileSync(resultsPath, 'utf8')) as Json : {};
const save = () => writeFileSync(resultsPath, JSON.stringify(results, null, 1));

// ---------- process management (only what we start) ----------
const children: ChildProcess[] = [];
let vite: ViteDevServer | undefined;
function killTree(c: ChildProcess) {
  if (c.pid === undefined || c.exitCode !== null) return;
  if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(c.pid), '/T', '/F'], { stdio: 'ignore' });
  else c.kill();
}
process.on('exit', () => { children.forEach(killTree); });
async function startVite(): Promise<string> {
  if (!vite) {
    vite = await createServer({ root: join(root, 'client'), logLevel: 'error', server: { host: '127.0.0.1', port: vitePort, strictPort: true, hmr: false, watch: null } });
    await vite.listen();
  }
  return `http://127.0.0.1:${vitePort}/`;
}

interface TickSample { ts: string; players: number; conns: number; tickAvgMs: number; tickMaxMs: number; tickIoAvgMs: number; sockAvgMs?: number; sockMaxMs?: number; heapMB: number; rssMB: number }
function startGameServer(): { proc: ChildProcess; samples: TickSample[]; ready: Promise<void> } {
  const samples: TickSample[] = [];
  const proc = spawn(process.execPath, [...process.execArgv, 'server/src/index.ts'], {
    cwd: root, env: { ...process.env, PORT: String(port), TEACHER_PIN: pin }, stdio: ['ignore', 'pipe', 'pipe'],
  });
  children.push(proc);
  let buf = '';
  const ready = new Promise<void>((res, rej) => {
    proc.once('exit', c => rej(Error('server exited ' + c)));
    proc.stdout!.on('data', (d: Buffer) => {
      buf += d.toString();
      let i: number;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
        if (line.startsWith('listening ')) res();
        else if (line.startsWith('{')) { try { const j = JSON.parse(line); if (j.stats) samples.push({ ts: j.stats, ...j }); } catch { /* ignore */ } }
      }
    });
    proc.stderr!.on('data', (d: Buffer) => { process.stderr.write('[server] ' + redact(d.toString())); });
  });
  return { proc, samples, ready };
}

// ---------- shared page helpers ----------
const errors: { step: string; page: string; msg: string }[] = [];
function watch(page: Page, step: string, name: string, extra?: (m: S2C) => void): Page {
  page.on('console', m => { if (m.type() === 'error') errors.push({ step, page: name, msg: redact(m.text()).slice(0, 200) }); });
  page.on('pageerror', e => errors.push({ step, page: name, msg: redact(String(e)).slice(0, 200) }));
  page.on('websocket', ws => {
    if (!ws.url().includes(`:${port}`)) return;
    ws.on('close', () => { wsClosed.push({ page: name, at: Date.now() }); });
    ws.on('framereceived', ({ payload }) => {
      const m = JSON.parse(payload.toString()) as S2C;
      if (m.t === 'error') { const k = step + '/' + name + ':' + m.code; serverErrors[k] = (serverErrors[k] ?? 0) + 1; }
      extra?.(m);
    });
  });
  return page;
}
const serverErrors: Record<string, number> = {};
const releaseAt = new Map<string, number>();
const wsClosed: { page: string; at: number }[] = [];

type Dbg = {
  night: { active: boolean; caught: boolean; place(s: { f: string; x: number; z: number; yaw: number | null }): void };
  player: { floorId: string; pos: { x: number; z: number }; yaw: number; pitch: number };
  remote: { visibleCount: number; snapshot: { f: string; p: number[][] } | null; chaserInfo: { x: number; z: number; mode: number; target: number } | null };
  input: { kbY: number };
  net: { send(m: unknown): void };
};
const dbgState = (p: Page) => p.evaluate(() => {
  const d = (window as unknown as { __sehwa?: Dbg }).__sehwa;
  if (!d) return null;
  return { active: d.night.active, caught: d.night.caught, f: d.player.floorId, x: d.player.pos.x, z: d.player.pos.z, chaser: d.remote.chaserInfo };
});
type Pt = { floor: FloorId; pos: { x: number; z: number } };
const walkRoute = (p: Page, pts: Pt[]) => p.evaluate(async (route) => {
  const d = (window as unknown as { __sehwa: Dbg }).__sehwa;
  for (const q of route) {
    let guard = 0;
    for (;;) {
      if (d.night.caught) return false;
      const dx = q.pos.x - d.player.pos.x, dz = q.pos.z - d.player.pos.z, dist = Math.hypot(dx, dz);
      const same = q.floor === d.player.floorId;
      if (same && dist < 0.05) break;
      const step = same ? Math.min(dist, 0.34) : 0;
      d.night.place({ f: q.floor, x: same ? d.player.pos.x + dx / dist * step : q.pos.x, z: same ? d.player.pos.z + dz / dist * step : q.pos.z, yaw: same ? Math.atan2(-dx, -dz) : null });
      await new Promise(r => setTimeout(r, 85));
      if (++guard > 300) throw Error('Walk timed out on ' + q.floor);
      if (!same) break;
    }
  }
  return true;
}, pts);
async function routeTo(p: Page, to: Pt): Promise<Pt[] | null> {
  const s = await dbgState(p);
  return s ? findPath(layout, { floor: s.f as FloorId, pos: { x: s.x, z: s.z } }, to) : null;
}
/** First `maxLen` metres of a route (same-floor legs only count), so a long walk can be re-planned. */
function cutRoute(route: Pt[], maxLen: number): Pt[] {
  const o: Pt[] = []; let len = 0;
  for (let i = 0; i < route.length; i++) {
    o.push(route[i]!);
    if (i > 0 && route[i]!.floor === route[i - 1]!.floor) len += Math.hypot(route[i]!.pos.x - route[i - 1]!.pos.x, route[i]!.pos.z - route[i - 1]!.pos.z);
    if (len >= maxLen) break;
  }
  return o;
}

/** Send standUp only once the server's cocoa timer (caught.releaseAt) is over, like the real button does. */
async function standWhenReady(p: Page, name: string, until: number) {
  while (Date.now() < until && (await dbgState(p))?.caught) {
    if (Date.now() > (releaseAt.get(name) ?? 0) + 400) await p.evaluate(() => (window as unknown as { __sehwa: Dbg }).__sehwa.net.send({ t: 'standUp' }));
    await sleep(2500);
  }
}
async function launch(): Promise<Browser> {
  return chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--hide-scrollbars'] });
}

// ---------- step 1: walk 5F -> B1 ----------
async function stepWalk(): Promise<void> {
  const base = await startVite();
  const browser = await launch();
  const shots = join(out, 'walk'); mkdirSync(shots, { recursive: true });
  const log: string[] = [];
  const floorsSeen: string[] = [];
  let stuck = 0, notes = '';
  try {
    const page = watch(await (await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 })).newPage(), 'walk', 'player');
    const s5 = stairRect('5F');
    const startX = (s5.x0 + s5.x1) / 2 - 0.5;
    await page.goto(`${base}?mode=proto&world=1&chaser=0&floor=5F&x=${startX}&z=0&yaw=0`, { waitUntil: 'load' });
    await page.waitForFunction('window.__player && window.__player.world', undefined, { timeout: 120_000 });
    await sleep(3500);
    const state = () => page.evaluate(`(() => { const p = window.__player; return { f: p.pc.floorId, x: +p.pc.pos.x.toFixed(2), z: +p.pc.pos.z.toFixed(2), y: +p.pc.camY().toFixed(2) }; })()`) as Promise<{ f: string; x: number; z: number; y: number }>;
    const go = (x: number, z: number, ms = 14000) => page.evaluate(`new Promise((res) => {
      const p = window.__player, tx = ${x}, tz = ${z}, lim = ${ms}, t0 = performance.now(); let lastD = 1e9, lastT = t0;
      function tick() {
        const dx = tx - p.pc.pos.x, dz = tz - p.pc.pos.z, d = Math.hypot(dx, dz);
        if (d < 0.3) { p.input.kbY = 0; return res('ok'); }
        const now = performance.now();
        if (d < lastD - 0.05) { lastD = d; lastT = now; }
        if (now - lastT > 3000) { p.input.kbY = 0; return res('stuck d=' + d.toFixed(2)); }
        if (now - t0 > lim) { p.input.kbY = 0; return res('timeout d=' + d.toFixed(2)); }
        p.pc.yaw = Math.atan2(-dx, -dz); p.pc.pitch = -0.25; p.input.kbY = 1; setTimeout(tick, 30);
      }
      tick();
    })`) as Promise<string>;
    const s0 = await state();
    log.push(`start ${JSON.stringify(s0)}`);
    floorsSeen.push(s0.f);
    // Walk the nav route 5F -> B1 (corridor next to the first stairwell), point by point.
    const sb = stairRect('B1');
    const route = findPath(layout, { floor: '5F', pos: { x: s0.x, z: s0.z } }, { floor: 'B1', pos: { x: (sb.x0 + sb.x1) / 2 - 0.5, z: 0 } });
    if (!route) throw Error('no nav route 5F -> B1');
    log.push(`route ${route.length} points`);
    let n = 0, minY = 99, maxY = -99;
    // The nav graph is made for point agents: its stair entry node sits 0.2 m from the centre-wall end, closer than the player radius.
    // Like a student would, step sideways inside the 1 m entry zone before turning into a flight.
    const zEntry = s5.z1 - 1.0;
    const wps: Pt[] = [];
    route.slice(1).forEach((q, i) => {
      const prev = i === 0 ? route[0]! : route[i]!;
      if (prev.floor === q.floor && prev.pos.z > zEntry - 0.01 && q.pos.z < zEntry - 0.2 && Math.abs(prev.pos.x - q.pos.x) > 0.3) wps.push({ floor: prev.floor, pos: { x: q.pos.x, z: prev.pos.z } });
      wps.push(q);
    });
    for (const q of wps) {
      const r = await go(q.pos.x, q.pos.z);
      const s = await state();
      if (floorsSeen.at(-1) !== s.f) floorsSeen.push(s.f);
      minY = Math.min(minY, s.y); maxY = Math.max(maxY, s.y);
      log.push(`#${++n} -> ${q.floor}(${q.pos.x.toFixed(1)},${q.pos.z.toFixed(1)}): ${r} now ${JSON.stringify(s)}`);
      if (r !== 'ok') { stuck++; notes += `waypoint #${n} ${r} at ${JSON.stringify(s)}; `; }
      if (n % 4 === 0) await page.screenshot({ path: join(shots, `wp${String(n).padStart(2, '0')}-${s.f}.png`) });
    }
    await sleep(400);
    const end = await state();
    await page.screenshot({ path: join(shots, 'end-B1.png') });
    const events = await page.evaluate("window.__player.log.filter((l) => l.startsWith('floor'))") as string[];
    log.push(`end ${JSON.stringify(end)}`, `floor events ${JSON.stringify(events)}`);
    const expectFloors = ['5F', '4F', '3F', '2F', '1F', 'B1'];
    const order = expectFloors.every(f => floorsSeen.includes(f));
    results.walk = {
      pass: stuck === 0 && end.f === 'B1' && order, stuck, endFloor: end.f, endY: end.y, floorsSeen, waypoints: n, camYRange: [minY, maxY],
      floorEvents: events.length, notes,
    };
  } finally { await browser.close(); }
  writeFileSync(join(out, 'walk.log'), log.join('\n') + '\n');
  save();
}

// ---------- shared student/teacher stack for steps 2 and 3 ----------
interface Stack {
  base: string; browser: Browser; teacher: Page; room(): string; server: ReturnType<typeof startGameServer>;
  ids: Map<string, number>; hints: Map<string, { t: number; floor: FloorId }[]>;
  enter(name: string): Promise<Page>; pickTeam1(...pages: Page[]): Promise<void>;
}
async function startStack(step: string): Promise<Stack> {
  const server = startGameServer();
  await server.ready;
  const base = await startVite();
  const browser = await launch();
  const ids = new Map<string, number>();
  let roomCode = '';
  const hints = new Map<string, { t: number; floor: FloorId }[]>();
  const wsUrl = `ws://127.0.0.1:${port}/`;
  const newTab = async (name: string, query: string) => {
    hints.set(name, []);
    const page = watch(await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 }), step, name, m => {
      if (m.t === 'welcome') { ids.set(name, m.you); if (name === 'teacher') roomCode = m.room; }
      if (m.t === 'caught' && m.id === ids.get(name)) releaseAt.set(name, m.releaseAt);
      if (m.t === 'chaserHint') hints.get(name)!.push({ t: Date.now(), floor: m.floor });
    });
    await page.addInitScript('(() => { const fr = { n: 0, last: 0, max: 0, slow: 0, t0: performance.now() }; window.__fr = fr; function f(t) { if (fr.last) { const g = t - fr.last; if (g > fr.max) fr.max = g; if (g > 1000) fr.slow++; } fr.last = t; fr.n++; requestAnimationFrame(f); } requestAnimationFrame(f); })()');
    await page.route('**/config.json*', async route => {
      const response = await route.fetch();
      if (!response.ok()) throw Error('config.json unavailable');
      await route.fulfill({ response, json: { ...await response.json(), serverUrl: wsUrl } });
    });
    await page.goto(new URL(query, base).href);
    return page;
  };
  const teacher = await newTab('teacher', '?teacher=1');
  await teacher.fill('[name=pin]', pin);
  await teacher.click('form .key');
  await teacher.waitForSelector('.desk');   // P-26: no room code, students join the one current class
  await sleep(300);
  return {
    base, browser, teacher, room: () => roomCode, server, ids, hints,
    async enter(name) {
      const page = await newTab(name, '?mode=lobby&debug=1');
      await page.fill('[name=nickname]', name);
      await page.click('form .key');
      await page.waitForSelector('.wait2d');   // 2D waiting screen with team cards
      return page;
    },
    async pickTeam1(...pages) {   // each student presses the team 1 card on their own waiting screen (P-26)
      for (const p of pages) {
        await pickTeam(p, 1);
        await sleep(400);
      }
    },
  };
}
async function closeStack(st: Stack | undefined) {
  if (!st) return;
  try { await st.browser.close(); } catch { /* ignore */ }
  killTree(st.server.proc);
  await vite?.close(); vite = undefined;
  await sleep(500);
}
async function startNight(st: Stack, ...tabs: Page[]) {
  await startAll(st.teacher);
  const t0 = Date.now();
  for (;;) {
    const ss = await Promise.all(tabs.map(dbgState));
    if (ss.every(s => s?.active)) return Date.now();
    if (Date.now() - t0 > 90_000) throw Error('night did not start on all tabs');
    await sleep(300);
  }
}

// ---------- step 2: chaser follows a fleeing student across floors ----------
async function stepChase(): Promise<void> {
  let st: Stack | undefined;
  const timeline: string[] = [];
  const follows: Json[] = [];
  const hintLog: { t: number; floor: string }[] = [];
  let caughtA = 0;
  try {
    st = await startStack('chase');
    const A = await st.enter('A'), B = await st.enter('B');
    await sleep(800);
    await st.pickTeam1(A, B);
    const nightAt = await startNight(st, A, B);
    timeline.push(`night start +0s`);
    const idA = st.ids.get('A')!;
    // B parks at its 5F stairwell as a second target, A plays the fleeing student.
    const rb = await routeTo(B, stairSpot('5F')); if (rb) await walkRoute(B, rb);
    const t0 = Date.now(); const LIMIT = 12 * 60_000;
    const hintA = () => st!.hints.get('A')!.at(-1)?.floor;
    let lastHint: string | undefined;
    const sec = () => ((Date.now() - nightAt) / 1000).toFixed(0);
    while (Date.now() - t0 < LIMIT && follows.length < 3) {
      const s = await dbgState(A);
      if (!s) break;
      const hf = hintA();
      if (hf && hf !== lastHint) { timeline.push(`+${sec()}s chaser floor ${lastHint ?? '-'} -> ${hf} (A on ${s.f})`); hintLog.push({ t: Date.now(), floor: hf }); lastHint = hf; }
      if (s.caught) {
        caughtA++; timeline.push(`+${sec()}s A caught (#${caughtA})`);
        await standWhenReady(A, 'A', Date.now() + 5 * 60_000);
        continue;
      }
      if (!hf) { await sleep(500); continue; }
      if (hf !== s.f) {
        // Chaser is on another floor: go to the stairwell of its floor (A approaches it via stairs).
        const r = await routeTo(A, park(hf));
        if (r) { try { await walkRoute(A, cutRoute(r, 12)); } catch { /* retry */ } } else await sleep(500);
        continue;
      }
      const c = s.chaser;
      if (!c) { await sleep(400); continue; }
      const dist = Math.hypot(c.x - s.x, c.z - s.z);
      if ((c.mode === CHASER_STATE.CHASE && c.target === idA) || (c.mode === CHASER_STATE.SUSPECT && dist < 10)) {
        // Flee: down one floor (up from B1) through the first stairwell, then wait to see whether the chaser follows.
        const idx = FLOORS.indexOf(s.f as FloorId);
        const toF = idx < FLOORS.length - 1 ? FLOORS[idx + 1]! : FLOORS[idx - 1]!;
        const fromF = s.f;
        timeline.push(`+${sec()}s A chased on ${fromF} (dist ${dist.toFixed(1)}), fleeing to ${toF}`);
        const r = await routeTo(A, { floor: toF, pos: { x: (stairRect(toF).x0 + stairRect(toF).x1) / 2, z: stairRect(toF).z1 - 1.0 } });
        if (r) { try { await walkRoute(A, r); } catch (e) { timeline.push('walk: ' + String(e)); } }
        const arrived = (await dbgState(A))?.f;
        if (arrived !== toF) { timeline.push(`+${sec()}s A did not arrive on ${toF} (on ${arrived}, caught=${(await dbgState(A))?.caught})`); continue; }
        const tWait = Date.now(); let ok = false;
        while (Date.now() - tWait < 30_000) {
          if (hintA() === toF) { ok = true; break; }
          if ((await dbgState(A))?.caught) break;
          await sleep(400);
        }
        const rec = { from: fromF, to: toF, followed: ok, secondsToFollow: ok ? +((Date.now() - tWait) / 1000).toFixed(1) : null, atNightSec: +sec() };
        timeline.push(`+${sec()}s follow check ${JSON.stringify(rec)}`);
        if (ok) follows.push(rec);
        continue;
      }
      // Not noticed yet: stand in the corridor in line with the stairwell opening, where the patrolling chaser can see us, and wait.
      const pk = park(s.f as FloorId);
      if (Math.hypot(pk.pos.x - s.x, pk.pos.z - s.z) > 1) { const r = await routeTo(A, pk); if (r) { try { await walkRoute(A, r); } catch { /* retry */ } } } else await sleep(150);
    }
    // adjacent-floor transitions of the chaser seen by tab A (1 Hz hints)
    const trans: string[] = [];
    const allHints = st.hints.get("A")!;
    for (let i = 1; i < allHints.length; i++) if (allHints[i]!.floor !== allHints[i - 1]!.floor) trans.push(`${allHints[i - 1]!.floor}>${allHints[i]!.floor}`);
    const adjacent = trans.filter(t => { const [a, b] = t.split('>') as FloorId[]; return Math.abs(FLOORS.indexOf(a!) - FLOORS.indexOf(b!)) === 1; }).length;
    const down = follows.filter(f => FLOORS.indexOf(f.to as FloorId) > FLOORS.indexOf(f.from as FloorId)).length;
    await A.screenshot({ path: join(out, 'chase-A-end.png') });
    results.chase = {
      pass: down >= 1, followsDown: down, followsTotal: follows.length, follows, chaserFloorTransitions: trans, adjacentTransitions: adjacent,
      caughtA, tickSamples: st.server.samples.length, timeline,
    };
  } catch (e) {
    results.chase = { pass: false, error: redact(String(e)), timeline };
  } finally {
    writeFileSync(join(out, 'chase.log'), timeline.join('\n') + '\n');
    await closeStack(st);
    save();
  }
}

// ---------- step 3: 30 bots + 2 browser students ----------
async function stepLoad(): Promise<void> {
  let st: Stack | undefined;
  let bots: ChildProcess | undefined;
  const botLines: Json[] = [];
  const notes: string[] = [];
  const cpuBefore = loadavg()[0]!;
  try {
    st = await startStack('load');
    const A = await st.enter('A'), B = await st.enter('B');
    await sleep(800);
    await st.pickTeam1(A, B);
    // Bots join the current class and press a team card themselves on the waiting screen (P-26).
    const botMinutes = minutes + 3;
    bots = spawn(process.execPath, [...process.execArgv, 'tools/bots.ts', '--room', st.room(), '--url', `ws://127.0.0.1:${port}`, '--count', '30', '--minutes', String(botMinutes)], {
      cwd: root, env: { ...process.env }, stdio: ['ignore', 'pipe', 'pipe'],
    });
    children.push(bots);
    let botBuf = '';
    bots.stdout!.on('data', (d: Buffer) => {
      botBuf += d.toString(); let i: number;
      while ((i = botBuf.indexOf('\n')) >= 0) { const l = botBuf.slice(0, i).trim(); botBuf = botBuf.slice(i + 1); if (l.startsWith('{')) { try { botLines.push(JSON.parse(l)); } catch { /* ignore */ } } }
    });
    bots.stderr!.on('data', (d: Buffer) => notes.push('bots stderr: ' + redact(d.toString()).slice(0, 200)));
    // wait until the server sees 32 students
    const w0 = Date.now();
    while (Date.now() - w0 < 90_000 && !(st.server.samples.at(-1)?.players === 32)) await sleep(1000);
    await sleep(45_000); // let bots finish joining teams
    const nightAt = await startNight(st, A, B);
    const nightEnd = nightAt + minutes * 60_000;
    notes.push(`night at ${new Date(nightAt).toISOString()}, window ${minutes} min, load average before ${cpuBefore.toFixed(2)}`);
    // T3-16: one spectating teacher (second teacher connection on the same room), new target every 20 s
    let watchStop = () => {};
    if (args.watch) {
      const { default: WebSocket } = await import('ws');
      const tw = new WebSocket(`ws://127.0.0.1:${port}`);
      const w = { snaps: 0, watching: 0, gone: 0, errors: 0, switches: 0, floors: new Set<string>() };
      let ids: number[] = [];
      tw.on('open', () => tw.send(JSON.stringify({ t: 'hello', room: st!.room(), name: '', role: 'teacher', pin })));
      tw.on('message', (d) => {
        const m = JSON.parse(String(d)) as S2C;
        if (m.t === 'snap') { w.snaps++; w.floors.add(m.f); }
        else if (m.t === 'watching') { w.watching++; if (m.gone) w.gone++; }
        else if (m.t === 'error') w.errors++;
        else if (m.t === 'overview') ids = m.p.map(q => q[0]);
      });
      const pick = () => {
        if (tw.readyState !== WebSocket.OPEN || ids.length === 0) return;
        w.switches++;
        tw.send(JSON.stringify({ t: 'watch', target: w.switches % 5 === 0 ? { c: 0 } : { p: ids[Math.floor(Math.random() * ids.length)]! } }));
      };
      const t0 = Date.now();
      setTimeout(pick, 2000);
      const iv = setInterval(pick, 20_000);
      watchStop = () => {
        clearInterval(iv); tw.close();
        const sec = (Date.now() - t0) / 1000;
        notes.push(`watch: ${w.snaps} snaps in ${sec.toFixed(0)} s (${(w.snaps / sec).toFixed(1)}/s), floors ${[...w.floors].join(',')}, switches ${w.switches}, watching ${w.watching}, gone ${w.gone}, errors ${w.errors}`);
      };
    }
    // activity for both tabs
    const rnd = (a: number, b: number) => a + Math.random() * (b - a);
    const activity = async (p: Page, name: string) => {
      let caught = 0, moves = 0;
      while (Date.now() < nightEnd) {
        const s = await dbgState(p);
        if (!s) break;
        if (s.caught) {
          caught++;
          await standWhenReady(p, name, nightEnd);
          continue;
        }
        const f = Math.random() < 0.25 ? FLOORS[1 + Math.floor(Math.random() * 6)]! : s.f as FloorId;
        const r = await routeTo(p, { floor: f, pos: { x: rnd(20, 100), z: rnd(-0.8, 0.8) } });
        if (r) { try { await walkRoute(p, cutRoute(r, 25)); moves++; } catch { /* retry */ } }
        await sleep(rnd(1500, 6000));
      }
      return { name, caught, moves };
    };
    const acts = await Promise.all([activity(A, 'A'), activity(B, 'B')]);
    watchStop();
    const fr = await Promise.all([A, B].map(p => p.evaluate(() => {
      const f = (window as unknown as { __fr: { n: number; max: number; slow: number; t0: number } }).__fr;
      return { avgFps: +(f.n / ((performance.now() - f.t0) / 1000)).toFixed(1), maxFrameGapMs: Math.round(f.max), gapsOver1s: f.slow };
    })));
    await A.screenshot({ path: join(out, 'load-A-end.png') });
    // tick samples that fall inside the night window with all 32 students connected
    const inWin = st.server.samples.filter(s => { const t = Date.parse(s.ts); return t > nightAt && t <= nightEnd + 5000; });
    const full = inWin.filter(s => s.players === 32);
    const avg = full.reduce((a, s) => a + s.tickAvgMs, 0) / Math.max(1, full.length);
    const max = Math.max(0, ...full.map(s => s.tickMaxMs));
    const over5 = full.filter(s => s.tickMaxMs > 5).length, over2 = full.filter(s => s.tickAvgMs > 2).length;
    const last = botLines.at(-1) as Json | undefined;
    const botErrors = (last?.errors ?? {}) as Record<string, number>;
    const botClosed = Number(last?.closed ?? 0), botReconn = Number(last?.reconnected ?? 0);
    const tabCloses = wsClosed.length;
    const lastSample = full.at(-1), firstSample = full[0];
    const droppedConns = full.filter(s => s.conns !== 33).length;
    results.load = {
      pass: Object.keys(botErrors).length === 0 && botClosed === 0 && tabCloses === 0 && droppedConns === 0 && avg <= 2 && max <= 5,
      metricsPass: { avgTick: avg <= 2, maxTick: max <= 5 },
      reliabilityPass: Object.keys(botErrors).length === 0 && botClosed === 0 && tabCloses === 0 && droppedConns === 0,
      minutes, samplesInWindow: inWin.length, samplesFull: full.length,
      tickAvgMs: +avg.toFixed(3), tickMaxMs: +max.toFixed(3), samplesOver5msMax: over5, samplesOver2msAvg: over2,
      tickIoAvgMs: +(full.reduce((a, s) => a + s.tickIoAvgMs, 0) / Math.max(1, full.length)).toFixed(3),
      // socket thread (T3-10 ⑤): write time per batch, off the game tick
      sockAvgMs: +(full.reduce((a, s) => a + (s.sockAvgMs ?? 0), 0) / Math.max(1, full.length)).toFixed(3), sockMaxMs: +Math.max(0, ...full.map(s => s.sockMaxMs ?? 0)).toFixed(3),
      heapMB: [firstSample?.heapMB, lastSample?.heapMB], rssMB: [firstSample?.rssMB, lastSample?.rssMB],
      botErrors, botClosed, botReconnected: botReconn, botLast: last, tabWsCloses: tabCloses, droppedConnSamples: droppedConns,
      tabs: acts, tabFrames: fr, loadAvgBefore: +cpuBefore.toFixed(2), cpuCount: cpus().length,
      perSample: full.map(s => ({ ts: s.ts, avg: s.tickAvgMs, max: s.tickMaxMs, io: s.tickIoAvgMs, sock: s.sockAvgMs, sockMax: s.sockMaxMs, players: s.players })), notes,
    };
  } catch (e) {
    results.load = { pass: false, error: redact(String(e)), notes };
  } finally {
    if (bots) killTree(bots);
    await closeStack(st);
    save();
  }
}

// ---------- report ----------
function report() {
  const w = results.walk as Json | undefined, c = results.chase as Json | undefined, l = results.load as Json | undefined;
  const errsByStep = (results.errors ?? []) as { step: string; page: string; msg: string }[];
  const mark = (v: unknown) => v === undefined ? 'NOT RUN' : v ? 'PASS' : 'FAIL';
  const j = (v: unknown) => '`' + JSON.stringify(v) + '`';
  const L: string[] = ['# T3-9 3단계 끝 자동 검증', '', `실행: ${new Date().toISOString()} (자동 생성: \`npx tsx tools/stage3-check.ts\`)`, '',
    '| 항목 | 결과 | 핵심 숫자 |', '|---|---|---|',
    `| ① 5층 -> B1 걸어 내려가기 | ${mark(w?.pass)} | ${w ? `끼임 ${w.stuck}, 도착 ${w.endFloor}, 방문 층 ${(w.floorsSeen as string[]).join('>')}` : '-'} |`,
    `| ② 교무부장님 층 넘어 추격 | ${mark(c?.pass)} | ${c ? `내려가며 따라옴 ${c.followsDown ?? 0}회, 층 이동 ${(c.adjacentTransitions as number | undefined) ?? '-'}회` : '-'} |`,
    `| ③ 봇 30 + 브라우저 2탭 ${l?.minutes ?? '-'}분 | ${mark(l?.pass)} | ${l && !l.error ? `틱 평균 ${l.tickAvgMs}ms(목표 ≤2), 최대 ${l.tickMaxMs}ms(목표 ≤5), 끊김 ${Number(l.botClosed) + Number(l.tabWsCloses)}` : '-'} |`,
    `| ④ 콘솔 에러 0 | ${errsByStep.length === 0 && (w || c || l) ? 'PASS' : errsByStep.length ? 'FAIL' : 'NOT RUN'} | ${errsByStep.length}건 |`, ''];
  if (w) L.push('## ① 걷기', '', j(w), '', '로그: `walk.log`, 캡처: `walk/`', '');
  if (c) L.push('## ② 추격', '', j({ ...c, timeline: undefined }), '', '타임라인(`chase.log`):', '```', ...((c.timeline as string[] | undefined) ?? []).slice(0, 40), '```', '');
  if (l) {
    const { perSample, ...rest } = l as Json & { perSample?: unknown[] };
    L.push('## ③ 부하', '', j(rest), '');
    if (perSample) { L.push('| 구간 | 평균(ms) | 최대(ms) | io(ms) | 소켓 스레드 평균·최대(ms) | 학생 |', '|---:|---:|---:|---:|---:|---:|'); (perSample as { ts: string; avg: number; max: number; io: number; sock?: number; sockMax?: number; players: number }[]).forEach((s, i) => L.push(`| ${i + 1} | ${s.avg} | ${s.max} | ${s.io} | ${s.sock ?? '-'} · ${s.sockMax ?? '-'} | ${s.players} |`)); L.push(''); }
  }
  L.push('## ④ 콘솔 에러', '', '(서버 `error` 프레임은 콘솔 에러가 아니라 따로 센다: ' + JSON.stringify(results.serverErrors ?? {}) + ')', '', errsByStep.length ? errsByStep.slice(0, 20).map(e => `- [${e.step}/${e.page}] ${e.msg}`).join('\n') : '없음', '');
  writeFileSync(join(out, 'report.md'), L.join('\n'));
}

try {
  for (const s of steps) {
    console.log(`== step ${s}`);
    if (s === 'walk') await stepWalk();
    else if (s === 'chase') await stepChase();
    else if (s === 'load') await stepLoad();
    else throw Error('unknown step ' + s);
    console.log(JSON.stringify(results[s === 'walk' ? 'walk' : s === 'chase' ? 'chase' : 'load']).slice(0, 600));
  }
} finally {
  const prev = ((results.errors ?? []) as { step: string }[]).filter(e => !steps.includes(e.step));
  results.errors = [...prev, ...errors];
  results.serverErrors = { ...((results.serverErrors ?? {}) as Record<string, number>), ...serverErrors };
  save();
  report();
  await vite?.close();
}
