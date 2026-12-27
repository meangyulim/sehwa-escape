// Stairwell chaser capture (T3-2c): reuses multi-check scaffolding. TEACHER_PIN must be set in the environment. Defaults to a local server and Vite.
// npx tsx tools/multi-check.ts [--base https://host/path/] [--server wss://host/] [--out DIR]
// --standup checks the cocoa/stand-up path instead. --url is the old night-stage2 alias.
import { startAll, endAll } from './lib/desk.ts';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { connect } from 'node:net';
import { resolve, join } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium, type Page } from 'playwright';
import { createServer, type ViteDevServer } from 'vite';
import { NET } from '@sehwa/shared/constants';
import type { S2C } from '@sehwa/shared/protocol';
import building from '../data/building.json' with { type: 'json' };
import { buildLayout, findPath, getRoom } from '../shared/layout.ts';
import type { BuildingDef, FloorId } from '../shared/types.ts';

const root = resolve(import.meta.dirname, '..');
const { values: args } = parseArgs({ options: {
  base: { type: 'string' }, url: { type: 'string' }, server: { type: 'string' },
  out: { type: 'string' }, standup: { type: 'boolean' },
} });
const out = resolve(args.out ?? join(root, 'tools', 'out', 'multi', 'browser'));
const base = new URL(args.base ?? args.url ?? 'http://127.0.0.1:5173/');
if (!base.pathname.endsWith('/')) base.pathname += '/';
const server = new URL(args.server ?? `ws://127.0.0.1:${process.env.PORT ?? NET.PORT}`);
const local = (u: URL) => ['127.0.0.1', 'localhost'].includes(u.hostname);
if (!['http:', 'https:'].includes(base.protocol) || !['ws:', 'wss:'].includes(server.protocol) ||
    (!local(server) && server.protocol !== 'wss:')) throw Error('Expected an HTTP(S) base and a WSS server (WS for localhost)');
const pin = process.env.TEACHER_PIN;
if (!pin) throw Error('Set TEACHER_PIN in the environment');
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const layout = buildLayout(building as unknown as BuildingDef);
const hold = getRoom(layout, (building as unknown as BuildingDef).holdRoomId)!;

let vite: ViteDevServer | undefined;
let game: ReturnType<typeof spawn> | undefined;
const portUp = (port: number) => new Promise<boolean>(res => {
  const s = connect(port, '127.0.0.1').once('connect', () => { s.destroy(); res(true); }).once('error', () => res(false));
});
async function ensureServers() {
  if (!args.server && !(await portUp(Number(server.port)))) {
    game = spawn(process.execPath, [...process.execArgv, 'server/src/index.ts'], {
      cwd: root, stdio: 'inherit', env: { ...process.env, PORT: server.port },
    });
    process.once('exit', () => game?.kill());
    for (let i = 0; i < 75 && game.exitCode === null && !(await portUp(Number(server.port))); i++) await sleep(200);
    if (game.exitCode !== null || !(await portUp(Number(server.port)))) throw Error('Local game server did not start');
  }
  if (!args.base && !args.url) {
    // Other workspaces may be editing the client while the three tabs are running.
    vite = await createServer({ root: join(root, 'client'), server: {
      host: base.hostname, port: 5173, strictPort: false, hmr: false, watch: null,
    } });
    await vite.listen();
    const address = vite.httpServer?.address();
    if (!address || typeof address === 'string') throw Error('Local Vite server did not start');
    base.port = String(address.port);
  }
}

const ids = new Map<string, number>();
const hints: Record<string, string> = {};
const releases: { id: number; by: number | null }[] = [];
const errors: Record<string, string[]> = {};
function watch(page: Page, name: string): Page {
  errors[name] = [];
  page.on('console', m => { if (m.type() === 'error') errors[name]!.push(m.text()); });
  page.on('pageerror', e => errors[name]!.push(String(e)));
  page.on('websocket', socket => {
    if (socket.url() !== server.href) return; // Vite also uses a WebSocket.
    socket.on('framereceived', ({ payload }) => {
      const m = JSON.parse(payload.toString()) as S2C;
      if (m.t === 'welcome') ids.set(name, m.you);
      if (m.t === 'chaserHint') hints[name] = m.floor;
      if (m.t === 'rescued' && name === 'A') releases.push({ id: m.id, by: m.by });
      if (m.t === 'error') errors[name]!.push(m.code);
    });
  });
  return page;
}
const results: string[] = [];
function check(ok: boolean, what: string): void {
  results.push(`${ok ? 'PASS' : 'FAIL'} ${what}`);
  console.log(`${ok ? 'PASS' : 'FAIL'} ${what}`);
}
async function until(what: string, fn: () => Promise<boolean>, ms: number): Promise<boolean> {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { if (await fn()) return true; await sleep(250); }
  console.log(`timeout: ${what}`);
  return false;
}

// ---- in-page helpers (debug handles: window.__sehwa, ?debug=1) ----
type Dbg = {
  night: { active: boolean; caught: boolean; place(s: { f: string; x: number; z: number; yaw: number | null }): void };
  player: { floorId: string; pos: { x: number; z: number }; yaw: number; pitch: number };
  remote: { visibleCount: number; snapshot: { f: string; p: number[][] } | null; chaserInfo: { x: number; z: number; mode: number; target: number } | null };
  input: { kbY: number };
  net: { send(m: unknown): void };
};
const state = (p: Page) => p.evaluate(() => {
  const d = (window as unknown as { __sehwa?: Dbg }).__sehwa;
  if (!d) return null;
  return { active: d.night.active, caught: d.night.caught, f: d.player.floorId, x: d.player.pos.x, z: d.player.pos.z,
    seen: d.remote.visibleCount, snapP: d.remote.snapshot?.p.length ?? 0, chaser: d.remote.chaserInfo };
});
/** Walk the player along points (nav route) at ~3.6 m/s, like a real student would, so the server accepts the moves. */
const walk = (p: Page, pts: { floor: FloorId; pos: { x: number; z: number } }[]) => p.evaluate(async (route) => {
  const d = (window as unknown as { __sehwa: Dbg }).__sehwa;
  for (const q of route) {
    let guard = 0;
    for (;;) {
      // A catch can teleport us between two steps on the same route segment.
      if (d.night.caught) return false;
      const dx = q.pos.x - d.player.pos.x, dz = q.pos.z - d.player.pos.z, dist = Math.hypot(dx, dz);
      const same = q.floor === d.player.floorId;
      if (same && dist < 0.05) break;
      const step = same ? Math.min(dist, 0.3) : 0;
      d.night.place({ f: q.floor, x: same ? d.player.pos.x + dx / dist * step : q.pos.x, z: same ? d.player.pos.z + dz / dist * step : q.pos.z, yaw: same ? Math.atan2(-dx, -dz) : null });
      await new Promise(r => setTimeout(r, 85));
      if (++guard > 300) throw Error('Walk timed out on ' + q.floor);
      if (!same) break;
    }
  }
  return true;
}, pts);
const routeTo = async (p: Page, to: { floor: FloorId; pos: { x: number; z: number } }) => {
  const s = (await state(p))!;
  return findPath(layout, { floor: s.f as FloorId, pos: { x: s.x, z: s.z } }, to);
};

mkdirSync(out, { recursive: true });
let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
try {
  await ensureServers();
  browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--hide-scrollbars'] });
  const newTab = async (name: string, query: string) => {
    const page = watch(await browser!.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 }), name);
    // Override only this browser's config response, never the deployment or its files.
    await page.route('**/config.json*', async route => {
      const response = await route.fetch();
      if (!response.ok()) throw Error('config.json unavailable');
      await route.fulfill({ response, json: { ...await response.json(), serverUrl: server.href } });
    });
    await page.goto(new URL(query, base).href);
    return page;
  };
  const teacher = await newTab('teacher', '?teacher=1');
  await teacher.fill('[name=pin]', pin);
  await teacher.click('form .key');
  await teacher.waitForSelector('.desk .code');
  await sleep(300);
  const room = (await teacher.textContent('.desk .code'))!.trim();
  if (!ids.has('teacher')) throw Error('Teacher did not connect to the requested server');

  const enter = async (name: string) => {
    const page = await newTab(name, '?mode=lobby&debug=1');
    await page.fill('[name=room]', room);
    await page.fill('[name=nickname]', name);
    await page.click('form .key');
    await page.waitForSelector('.lobby canvas');
    return page;
  };
  const A = await enter("A");
  const B = await enter("B");
  check(ids.has('A') && ids.has('B') && ids.get('A') !== ids.get('B'), 'two distinct students welcomed on the requested server');
  await sleep(800);
  await A.screenshot({ path: join(out, 'a-day.png') });
  for (let i = 0; i < 2; i++) {
    await teacher.click('.unassigned button >> nth=0');
    await teacher.click('dialog .key:has-text("1조")');
    await sleep(400);
  }
  await startAll(teacher);
  check(await until('night active', async () => (await state(A))?.active === true && (await state(B))?.active === true, 60000), 'day -> night on both tabs');
  await until('night snapshots', async () => !!(await state(A))?.snapP && !!(await state(B))?.snapP, 10000);
  // A -> 4F stairwell entrance, B stays 5F stairwell entrance. Both face north (into the shaft) and wait for the chaser to use the stairs.
  const stairs = (f: FloorId) => layout.floors.find(x => x.id === f)!.stairs[0]!;
  const spot = (f: FloorId) => { const r = stairs(f); return { floor: f, pos: { x: (r.x0 + r.x1) / 2, z: r.z1 - 1.0 } }; };
  const park = async (p: Page, f: FloorId) => { const r = await routeTo(p, spot(f)); if (r) await walk(p, r); };
  await Promise.all([park(A, '4F'), park(B, '5F')]);
  await sleep(500);
  for (const p of [A, B]) await p.evaluate(() => { (window as unknown as { __sehwa: Dbg }).__sehwa.player.yaw = 0; });
  const shots: string[] = [];
  const t0 = Date.now();
  const done = new Set<string>();
  let n = 0;
  while (Date.now() - t0 < 14 * 60000 && n < 8 && !(done.has('A') && done.has('B'))) {
    for (const [name, p] of [['A', A], ['B', B]] as const) {
      const s = await state(p);
      if (!s || s.caught || !s.chaser) continue;
      const hint = hints[name];
      const r = stairs(s.f as FloorId);
      const inShaft = s.chaser.x >= r.x0 && s.chaser.x <= r.x1 && s.chaser.z >= r.z0 && s.chaser.z <= r.z1;
      if (inShaft && hint && hint !== s.f) {
        const tag = `${name}-on-${s.f}-chaser-on-${hint}-${n++}`;
        for (const pitch of [-0.15, -0.4, -0.7]) {
          await p.evaluate(([c, pt]) => {
            const d = (window as unknown as { __sehwa: Dbg }).__sehwa;
            const cc = d.remote.chaserInfo ?? c;
            d.player.yaw = Math.atan2(-(cc.x - d.player.pos.x), -(cc.z - d.player.pos.z)); d.player.pitch = pt;
          }, [s.chaser, pitch] as const);
          await sleep(300);
          await p.screenshot({ path: join(out, `${tag}-p${Math.round(-pitch * 100)}.png`) });
        }
        done.add(name); shots.push(tag);
        await sleep(1500);
      }
    }
    await sleep(150);
  }
  // Waiting-room capture: A runs at the chaser until caught (sits on a seat), then B walks in to rescue and we shoot B's view.
  await A.evaluate(() => {
    const d = (window as unknown as { __sehwa: Dbg }).__sehwa;
    const seek = setInterval(() => {
      const c = d.remote.chaserInfo;
      if (d.night.caught) { d.input.kbY = 0; clearInterval(seek); return; }
      if (c) { d.player.yaw = Math.atan2(-(c.x - d.player.pos.x), -(c.z - d.player.pos.z)); d.input.kbY = 1; } else d.input.kbY = 0;
    }, 100);
  });
  const gotA = await until('A caught', async () => (await state(A))!.caught, 6 * 60000);
  check(gotA, 'A caught (sits in the waiting room)');
  if (gotA && (await state(B))!.caught) {
    // B was caught too: it sits in the waiting room and looks at A's seat across the table.
    await sleep(2500);
    await B.evaluate(() => {
      const d = (window as unknown as { __sehwa: Dbg }).__sehwa;
      const a = d.remote.snapshot?.p.find(t => t[4] === 2);
      if (a) { d.player.yaw = Math.atan2(-(a[1]! - d.player.pos.x), -(a[2]! - d.player.pos.z)); d.player.pitch = -0.1; }
    });
    await sleep(500);
    await B.screenshot({ path: join(out, 'b-enters-hold-seated-A.png') });
  }
  if (gotA && !(await state(B))!.caught) {
    const toHold = await routeTo(B, { floor: hold.floor, pos: { x: hold.rect.x0 + 1.5, z: (hold.rect.z0 + hold.rect.z1) / 2 } });
    if (toHold) await walk(B, toHold);
    const eastDoor = { floor: hold.floor, pos: { x: hold.rect.x0 + (hold.rect.x1 - hold.rect.x0) * 0.8, z: (hold.rect.z0 + hold.rect.z1) / 2 } };
    const r2 = await routeTo(B, eastDoor);
    if (r2) await walk(B, r2);
    await B.evaluate(() => { const d = (window as unknown as { __sehwa: Dbg }).__sehwa; d.player.yaw = -Math.PI / 2; });
    await sleep(1200);
    await B.screenshot({ path: join(out, 'b-enters-hold-seated-A.png') });
  }
  check(shots.length >= 2, `captured chaser on the stairs from another floor: ${shots.join(', ') || 'none'}`);
  await endAll(teacher);
  await sleep(800);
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
