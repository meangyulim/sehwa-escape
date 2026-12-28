// TEACHER_PIN must be set in the environment. Defaults to a local server and Vite.
// npx tsx tools/multi-check.ts [--base https://host/path/] [--server wss://host/] [--out DIR]
// --seen-hide checks the T3-72 segment instead: hide in the chaser's sight -> hideOpen(seen) -> caught -> waiting room.
// --standup checks the cocoa/stand-up path instead. --url is the old night-stage2 alias.
import { openClass, startAll, endAll } from './lib/desk.ts';
import { pickTeam } from './lib/pickTeam.ts';
import { startServer } from '../server/src/index.ts';
import { createChaser } from '../server/src/chaser.ts';
import type { Hall } from '../server/src/hall.ts';
import { mkdirSync, writeFileSync } from 'node:fs';
import { connect } from 'node:net';
import { resolve, join } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium, type Page } from 'playwright';
import { createServer, type ViteDevServer } from 'vite';
import { NET } from '@sehwa/shared/constants';
import type { S2C } from '@sehwa/shared/protocol';
import building from '../data/building.json' with { type: 'json' };
import footprints from '../data/footprints.json' with { type: 'json' };
import { detour, insideFurniture, loadFootprints } from '../shared/furniture.ts';
import { buildLayout, findPath, getRoom } from '../shared/layout.ts';
import type { BuildingDef, FloorId } from '../shared/types.ts';

const root = resolve(import.meta.dirname, '..');
const { values: args } = parseArgs({ options: {
  base: { type: 'string' }, url: { type: 'string' }, server: { type: 'string' },
  out: { type: 'string' }, standup: { type: 'boolean' }, 'seen-hide': { type: 'boolean' },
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
const standup = args.standup;
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const layout = buildLayout(building as unknown as BuildingDef);
layout.furniture = loadFootprints(footprints as unknown as { floors: Partial<Record<string, number[][]>> });
const hold = getRoom(layout, (building as unknown as BuildingDef).holdRoomId)!;
const holdDoor = hold.doors.reduce((m, d) => ((d.width ?? 0) > (m.width ?? 0) ? d : m)), holdDoorId = `${hold.id}-door${hold.doors.indexOf(holdDoor) + 1}`;   // the big middle door

let vite: ViteDevServer | undefined;
let game: Awaited<ReturnType<typeof startServer>> | undefined;
const portUp = (port: number) => new Promise<boolean>(res => {
  const s = connect(port, '127.0.0.1').once('connect', () => { s.destroy(); res(true); }).once('error', () => res(false));
});
async function ensureServers() {
  if (!args.server && !(await portUp(Number(server.port)))) {
    game = await startServer({ port: Number(server.port), teacherPin: pin!, log: s => console.log(s) });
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

/** On our own server the chaser starts his round on the student's floor, about 25 m away. Left to chance he needs more than six minutes to come by in over
 *  half of the games (T5-143: 40 games each on the server before and after the change, 24 and 26), so the catch itself was only checked when lucky. */
function chaserOnFloor(f: FloorId, x: number): boolean {
  const play = game && [...(game.hub.current as Hall).games.values()][0];
  if (!play) return false;
  const end = layout.floors.find(q => q.id === f)!.rooms.reduce((m, r) => Math.max(m, r.rect.x1), 0);
  const at = x + 25 < end - 3 ? x + 25 : x - 25;
  for (const [team, c] of play.chasers) play.chasers.set(team, { ...createChaser(f, { x: at, z: 0 }, c.rng, 0, 'PATROL', c.role, c.tune), t: c.t, floorSince: c.t, roam: c.roam });
  return true;
}

let keepAway: ReturnType<typeof setInterval> | undefined;

const ids = new Map<string, number>();
const objState = new Map<string, string>();   // last door/object states broadcast by the server
const hideOpens: { why: string; step: string; spot: string; found?: number }[] = [];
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
      if (m.t === 'obj') objState.set(m.id, String(m.state));
      if (m.t === 'objs') for (const [id, st] of m.s) objState.set(id, String(st));
      if (m.t === 'hideOpen' && name === 'B') hideOpens.push({ why: m.why, step: m.step, spot: m.spot, found: m.step === 'end' ? m.found : undefined });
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
  player: { floorId: string; pos: { x: number; z: number }; yaw: number };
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
const walk = (p: Page, pts: { floor: FloorId; pos: { x: number; z: number } }[], dangerR = 0) => p.evaluate(async ([route, dangerR]) => {
  const d = (window as unknown as { __sehwa: Dbg }).__sehwa;
  const trail: string[] = ['route ' + JSON.stringify(route.map(r => [r.floor, +r.pos.x.toFixed(2), +r.pos.z.toFixed(2)]))];
  for (const q of route) {
    let guard = 0, best = Infinity, bestAt = 0;
    for (;;) {
      // A catch can teleport us between two steps on the same route segment.
      if (d.night.caught) return false;
      // The chaser came close while we walk: give up (caller goes back to hiding) instead of being caught on the way.
      const ch = d.remote.chaserInfo;
      if (dangerR && ch && Math.hypot(ch.x - d.player.pos.x, ch.z - d.player.pos.z) < dangerR) return false;
      const dx = q.pos.x - d.player.pos.x, dz = q.pos.z - d.player.pos.z, dist = Math.hypot(dx, dz);
      const same = q.floor === d.player.floorId;
      if (same && dist < 0.05) break;
      // Blocked by furniture the nav route does not know about: stop after ~2 s without progress and let the caller pick another target.
      if (same) { if (dist < best - 0.15) { best = dist; bestAt = guard; } else if (guard - bestAt > 24) return false; }
      const step = same ? Math.min(dist, 0.3) : 0;
      d.night.place({ f: q.floor, x: same ? d.player.pos.x + dx / dist * step : q.pos.x, z: same ? d.player.pos.z + dz / dist * step : q.pos.z, yaw: same ? Math.atan2(-dx, -dz) : null });
      await new Promise(r => setTimeout(r, 85));
      if (guard < 6 || guard > 296) trail.push(`g${guard} target(${q.pos.x.toFixed(2)},${q.pos.z.toFixed(2)}) now(${d.player.pos.x.toFixed(2)},${d.player.pos.z.toFixed(2)})`);
      if (++guard > 300) throw Error('Walk timed out on ' + q.floor + '\n' + trail.join('\n'));
      if (!same) break;
    }
  }
  return true;
}, [pts, dangerR] as const);
const routeTo = async (p: Page, to: { floor: FloorId; pos: { x: number; z: number } }) => {
  const s = (await state(p))!;
  const inRect = (r: { x0: number; x1: number; z0: number; z1: number }, q: { x: number; z: number }) => q.x >= r.x0 && q.x <= r.x1 && q.z >= r.z0 && q.z <= r.z1;
  // Students start at classroom seats between desk columns/rows. Desks block a straight line, so go along the aisle to the
  // free side strip of the room (outside the desk grid), then to the door that is nearest the target, then on by nav route.
  const room = layout.floors.find(f => f.id === s.f)!.rooms.find(r => r.doors.length && inRect(r.rect, s));
  if (room && !(s.f === to.floor && inRect(room.rect, to.pos))) {
    const door = room.doors.reduce((m, d) => Math.hypot(d.pos.x - to.pos.x, d.pos.z - to.pos.z) < Math.hypot(m.pos.x - to.pos.x, m.pos.z - to.pos.z) ? d : m);
    const { x0, x1, z0, z1 } = room.rect;
    const sideX = Math.abs(door.pos.x - x0) < Math.abs(door.pos.x - x1) ? x0 + 0.6 : x1 - 0.6;
    const inward = door.pos.z < (z0 + z1) / 2 ? 0.6 : -0.6;
    const rest = findPath(layout, { floor: room.floor, pos: door.pos }, to);
    const pts = [{ x: sideX, z: s.z }, { x: sideX, z: door.pos.z + inward }, { x: door.pos.x, z: door.pos.z + inward }];
    if (!rest || !await walk(p, pts.map(pos => ({ floor: room.floor, pos })))) return null;
    // Doors start closed and block movement like in the game: open it the way a student does (interact), once.
    const doorId = `${room.id}-door${room.doors.indexOf(door) + 1}`;
    if (objState.get(doorId) !== 'open') {
      await p.evaluate((id) => (window as unknown as { __sehwa: Dbg }).__sehwa.net.send({ t: 'interact', id, action: 'open' }), doorId);
      await until(`door ${doorId} open`, async () => objState.get(doorId) === 'open', 3000);
    }
    return [{ floor: room.floor, pos: door.pos }, ...rest];
  }
  return findPath(layout, { floor: s.f as FloorId, pos: { x: s.x, z: s.z } }, to);
};

/** Route to a hiding spot inside a closed classroom: corridor -> nearest door (opened like a student does) -> free side strip -> spot. */
const routeToSpot = async (p: Page, spot: { roomId: string; pos: { x: number; z: number } }) => {
  const s = (await state(p))!;
  const room = layout.floors.find(f => f.id === s.f)!.rooms.find(r => r.id === spot.roomId);
  if (!room || !room.doors.length) return routeTo(p, { floor: s.f as FloorId, pos: spot.pos });
  const door = room.doors.reduce((m, d) => Math.hypot(d.pos.x - s.x, d.pos.z - s.z) < Math.hypot(m.pos.x - s.x, m.pos.z - s.z) ? d : m);
  const { x0, x1, z0, z1 } = room.rect;
  const inward = door.pos.z < (z0 + z1) / 2 ? 0.6 : -0.6;
  const sideX = Math.abs(spot.pos.x - x0) < Math.abs(spot.pos.x - x1) ? x0 + 0.6 : x1 - 0.6;
  const to = await routeTo(p, { floor: s.f as FloorId, pos: { x: door.pos.x, z: door.pos.z - inward } });   // leaves B's own classroom first, if it starts inside one
  if (!to || !await walk(p, to)) return null;
  const doorId = `${room.id}-door${room.doors.indexOf(door) + 1}`;
  if (objState.get(doorId) !== 'open') {
    await p.evaluate((id) => (window as unknown as { __sehwa: Dbg }).__sehwa.net.send({ t: 'interact', id, action: 'open' }), doorId);
    await until(`door ${doorId} open`, async () => objState.get(doorId) === 'open', 3000);
  }
  return [door.pos, { x: door.pos.x, z: door.pos.z + inward }, { x: sideX, z: door.pos.z + inward }, { x: sideX, z: spot.pos.z }, spot.pos].map(pos => ({ floor: s.f as FloorId, pos }));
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
  await teacher.waitForSelector('.desk'); await openClass(teacher);   // P-26: no room code any more, students join the one current class
  await sleep(300);
  if (!ids.has('teacher')) throw Error('Teacher did not connect to the requested server');

  const enter = async (name: string) => {
    const page = await newTab(name, '?mode=lobby&debug=1');
    await page.fill('[name=nickname]', name);
    await page.click('form .key');
    await page.waitForSelector('.wait2d');   // 2D waiting screen with team cards, no 3D canvas
    return page;
  };
  const A = await enter("A");
  const B = await enter("B");
  check(ids.has('A') && ids.has('B') && ids.get('A') !== ids.get('B'), 'two distinct students welcomed on the requested server');
  await sleep(800);
  await A.screenshot({ path: join(out, 'a-wait.png') });
  for (const p of [A, B]) {   // both students press the team 1 card on their own screen (P-26)
    await pickTeam(p, 1);
    await sleep(400);
  }
  check(await until('team 1 cards', async () => (await A.locator('.wait2d .team-tag').first().getAttribute('aria-pressed')) === 'true' &&
    (await B.locator('.wait2d .team-tag').first().getAttribute('aria-pressed')) === 'true', 5000), 'both students are in team 1 (card pressed)');
  await startAll(teacher);
  // start -> 20 s day cut (3D is built then) -> night; allow the cut plus the 3D build
  check(await until('night active', async () => (await state(A))?.active === true && (await state(B))?.active === true, 60000), 'wait -> day cut -> night on both tabs');
  // recorders: what each tab saw at any moment (the chaser may arrive while we are still walking)
  for (const page of [A, B]) await page.evaluate(() => {
    const d = (window as unknown as { __sehwa: Dbg }).__sehwa;
    const rec = { seen: 0, chaser: false, edge: false };
    (window as unknown as { __rec: typeof rec }).__rec = rec;
    setInterval(() => {
      rec.seen = Math.max(rec.seen, d.remote.visibleCount);
      const c = d.remote.chaserInfo;
      if (c) rec.chaser = true;
      if (c && c.mode === 2 && document.querySelector('.cv-edge')?.classList.contains('on')) rec.edge = true;
    }, 100);
  });
  const rec = (p: Page) => p.evaluate(() => (window as unknown as { __rec: { seen: number; chaser: boolean; edge: boolean } }).__rec);
  await until('night snapshots', async () => !!(await state(A))?.snapP && !!(await state(B))?.snapP, 10000);
  const sa = (await state(A))!, sb = (await state(B))!;
  check(sa.f === '5F' && sb.f === '5F', `both on 5F (${sa.f}, ${sb.f})`);
  check(sa.snapP >= 1 && sb.snapP >= 1, `snapshots carry the other student (${sa.snapP}, ${sb.snapP})`);
  await A.screenshot({ path: join(out, 'a-night.png') });

  if (args['seen-hide']) {
    // B stands beside a hiding spot in a classroom with the door open and hides the moment the chaser is in view.
    const seenSpot = layout.floors.find(f => f.id === '5F')!.hideSpots.find(h => h.id === '3-1-h1')!;
    const to = await routeToSpot(B, seenSpot);
    check(!!to && await walk(B, to), 'B stands at the hiding spot');
    let sawIt = false;
    const hid = await until('chaser in view -> hide', async () => {
      const c = (await state(B))!.chaser, b = (await state(B))!;
      // mode 2 = CHASE; only hide once the chaser is actually chasing B (it has seen B), not just near.
      if (!c || c.mode !== 2 || c.target !== ids.get('B') || Math.hypot(c.x - b.x, c.z - b.z) > 14) return false;
      await B.evaluate((id) => (window as unknown as { __sehwa: Dbg }).__sehwa.net.send({ t: 'hide', spot: id }), seenSpot.id);
      sawIt = true; return true;
    }, 4 * 60000);
    check(hid && sawIt, 'B hid while the chaser was in view');
    check(await until('hideOpen seen start', async () => hideOpens.some(h => h.why === 'seen' && h.step === 'start'), 8000), 'server sent hideOpen why=seen start');
    check(await until('hideOpen end', async () => hideOpens.some(h => h.step === 'end' && h.found === ids.get('B')), 8000), 'hideOpen end found B');
    check(await until('B caught', async () => (await state(B))!.caught, 8000), 'B caught after the door opened');
    await sleep(2000);
    check((await state(B))!.f === hold.floor, 'B is in the waiting room floor');
    check(Object.values(errors).every(e => e.length === 0), `console errors 0 (${JSON.stringify(Object.fromEntries(Object.entries(errors).filter(([, e]) => e.length)))})`);
    throw new Error('seen-hide done');
  }

  // A and B walk toward each other (nav route, like real students) and should see each other
  const aPos0 = (await state(A))!, bPos0 = (await state(B))!;
  const midX = (aPos0.x + bPos0.x) / 2;
  const [ra, rb] = await Promise.all([
    routeTo(A, { floor: '5F', pos: { x: midX + (aPos0.x < bPos0.x ? -1.5 : 1.5), z: 0 } }),
    routeTo(B, { floor: '5F', pos: { x: midX + (aPos0.x < bPos0.x ? 1.5 : -1.5), z: 0 } }),
  ]);
  await Promise.all([ra ? walk(A, ra) : 0, rb ? walk(B, rb) : 0]);
  await sleep(1000);
  await A.screenshot({ path: join(out, 'a-sees-b.png') });
  await B.screenshot({ path: join(out, 'b-sees-a.png') });

  // B hides in the nearest hiding spot on 5F (server-side hide); A seeks the chaser as soon as it is in view
  const bNow = (await state(B))!;
  const spots = layout.floors.find(f => f.id === '5F')!.hideSpots;
  // Try the nearest hiding spots in order; a spot whose route is blocked (walk gives up) is skipped.
  const byDist = [...spots].sort((p, q) => Math.hypot(p.pos.x - bNow.x, p.pos.z - bNow.z) - Math.hypot(q.pos.x - bNow.x, q.pos.z - bNow.z));
  let spot = byDist[0]!, reached = false;
  for (const cand of byDist.slice(0, 5)) {
    const toSpot = await routeToSpot(B, cand);
    if (toSpot && await walk(B, toSpot)) { spot = cand; reached = true; break; }
  }
  check(reached, `B reached a hiding spot (${spot.id})`);
  await B.evaluate((id) => (window as unknown as { __sehwa: Dbg }).__sehwa.net.send({ t: 'hide', spot: id }), spot.id);
  await A.evaluate(() => {
    const d = (window as unknown as { __sehwa: Dbg }).__sehwa;
    const seek = setInterval(() => {
      const c = d.remote.chaserInfo;
      if (d.night.caught) { d.input.kbY = 0; clearInterval(seek); return; }
      if (c && !d.night.caught) { d.player.yaw = Math.atan2(-(c.x - d.player.pos.x), -(c.z - d.player.pos.z)); d.input.kbY = 1; } else d.input.kbY = 0;
    }, 100);
  });
  const near = chaserOnFloor('5F', (await state(A))!.x);
  const caught = await until('A caught', async () => (await state(A))!.caught, near ? 2 * 60000 : 12 * 60000);
  const ra2 = await rec(A);
  check(ra2.chaser, 'A saw the chaser in a server snap');
  console.log(ra2.edge ? 'PASS edge squeeze was on while A was the target' : 'WARN edge squeeze not sampled while A was the target (100 ms sampler, client-side timing; not counted)');
  check(caught, 'A got caught');
  await sleep(2500);
  await A.screenshot({ path: join(out, 'a-caught.png') });
  const afterCatch = (await state(A))!;
  check(afterCatch.f === hold.floor, `A is in the waiting room floor (${afterCatch.f})`);
  await B.screenshot({ path: join(out, 'b-hidden.png') });
  const bState = await state(B);
  check(!!bState && !bState.caught, 'B was not caught while hidden');

  if (standup) {
    check(await until('cocoa ready', async () => A.evaluate(() => document.querySelector('.cv-btn.on') !== null), 75000), 'cocoa mug emptied, stand-up button on');
    await A.screenshot({ path: join(out, 'a-standup.png') });
    await A.click('.cv-btn.on');
    check(await until('released', async () => !(await state(A))!.caught, 8000), 'A stood up by itself');
  } else {
    // On our own server he is kept on 1F until A is free again: this part checks the rescue, and B met him by chance on the way down in two runs of three (T5-144).
    if (near) { chaserOnFloor('1F', 0); keepAway = setInterval(() => chaserOnFloor('1F', 0), 2000); }
    // Leave the hiding spot only when the chaser is far away; if it comes close during the walk, go back to hiding and wait again.
    let toHoldOk = false;
    for (let attempt = 0; attempt < 6 && !toHoldOk; attempt++) {
      const far = await until('chaser far from B', async () => { const c = (await state(B))!.chaser; const b = (await state(B))!; return !c || Math.hypot(c.x - b.x, c.z - b.z) > 35; }, 45000);
      console.log('far', far, 'attempt', attempt, JSON.stringify(await state(B)));
      await B.evaluate(() => (window as unknown as { __sehwa: Dbg }).__sehwa.net.send({ t: 'hide', spot: null }));
      const front = { floor: hold.floor, pos: { x: holdDoor.pos.x, z: holdDoor.pos.z - 1 } };   // the corridor right in front of the big door
      const toHold = await routeTo(B, front);
      toHoldOk = !!toHold && await walk(B, toHold, 20);
      if (toHoldOk || (await state(B))!.caught) break;
      // chaser close or route blocked: hide again at the nearest reachable spot
      const bn = (await state(B))!;
      if (bn.f !== '5F') continue;   // stopped on the way down because the chaser is near: wait there until he is far, then go on
      const near = [...spots].sort((p, q) => Math.hypot(p.pos.x - bn.x, p.pos.z - bn.z) - Math.hypot(q.pos.x - bn.x, q.pos.z - bn.z));
      for (const cand of near.slice(0, 3)) {
        const t2 = await routeToSpot(B, cand);
        if (t2 && await walk(B, t2)) { await B.evaluate((id) => (window as unknown as { __sehwa: Dbg }).__sehwa.net.send({ t: 'hide', spot: id }), cand.id); break; }
      }
    }
    console.log('B after walk', JSON.stringify(await state(B)));
    await B.screenshot({ path: join(out, 'b-in-hold.png') });
    // open the door by hand like a student, then go round the furniture to a free place beside A
    if (objState.get(holdDoorId) !== 'open') {
      await B.evaluate((id) => (window as unknown as { __sehwa: Dbg }).__sehwa.net.send({ t: 'interact', id, action: 'open' }), holdDoorId);
      check(await until('office door open', async () => objState.get(holdDoorId) === 'open', 4000), `the big office door opened (${holdDoorId})`);
      await sleep(900);   // the leaves slide
    }
    const at = (await state(A))!, me = (await state(B))!;
    const beside = Array.from({ length: 24 }, (_, i) => ({ x: at.x + Math.cos(i * Math.PI / 12) * (i % 2 ? 1.1 : 0.85), z: at.z + Math.sin(i * Math.PI / 12) * (i % 2 ? 1.1 : 0.85) }))
      .filter(q => q.x > hold.rect.x0 + 0.4 && q.x < hold.rect.x1 - 0.4 && q.z < hold.rect.z1 - 0.4 && !insideFurniture(layout, hold.floor, q));
    let next = false;
    for (const q of beside.slice(0, 8)) {
      const now = (await state(B))!, path = findPath(layout, { floor: hold.floor, pos: { x: now.x, z: now.z } }, { floor: hold.floor, pos: q });
      if (path && await walk(B, detour(layout, path))) { next = true; break; }
      if (Math.hypot((await state(B))!.x - at.x, (await state(B))!.z - at.z) < 1.3) { next = true; break; }
    }
    check(next, `B walked from the big door to the table (${JSON.stringify([me.x, me.z, (await state(B))!.x, (await state(B))!.z, at.x, at.z].map(v => +v.toFixed(1)))})`);
    await sleep(500);
    const hasButton = await B.evaluate(() => document.querySelector('.nt-rescue')?.classList.contains('on') ?? false);
    check(hasButton, 'B shows the rescue button next to caught A');
    await B.screenshot({ path: join(out, 'b-rescue-button.png') });
    await B.keyboard.down('KeyR');
    await sleep(2500);
    await B.screenshot({ path: join(out, 'b-rescue-hold.png') });
    await sleep(3500);
    await B.keyboard.up('KeyR');
    check(await until('A released', async () => !(await state(A))!.caught, 6000), 'A rescued by B');
    clearInterval(keepAway);
  }
  check(releases.some(m => m.id === ids.get('A') && m.by === (standup ? null : ids.get('B'))), 'server confirmed the expected release');
  await sleep(1500);
  await A.screenshot({ path: join(out, 'a-released.png') });
  const fin = (await state(A))!;
  check(!fin.caught && fin.f === hold.floor, `A free again at the waiting room door (${fin.f})`);
  // If A was caught before the rendezvous, B can also see A in the waiting room.
  const ra1 = await rec(A), rb1 = await rec(B);
  check(ra1.seen >= 1 && rb1.seen >= 1, `A and B draw each other (A saw ${ra1.seen}, B saw ${rb1.seen})`);

  await teacher.screenshot({ path: join(out, 'teacher.png') });
  await endAll(teacher);
  await sleep(800);
  check(Object.values(errors).every(e => e.length === 0), `console errors 0 (${JSON.stringify(Object.fromEntries(Object.entries(errors).filter(([, e]) => e.length)))})`);
  if (results.some(r => r.startsWith('FAIL'))) process.exitCode = 1;
} catch (e) {
  if (String(e).includes('seen-hide done')) { if (results.some(r => r.startsWith('FAIL'))) process.exitCode = 1; }
  else { check(false, String(e).replaceAll(pin, '[redacted]')); process.exitCode = 1; }
} finally {
  clearInterval(keepAway);
  writeFileSync(join(out, 'result.txt'), results.join('\n') + '\n');
  await browser?.close();
  await vite?.close();
  await game?.close();
}
