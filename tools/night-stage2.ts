// T2-3c net test: real server + 2 student tabs + 1 teacher tab. Day -> night, see each other, A is caught, B rescues A.
//   npx tsx tools/night-stage2.ts [--out tools/out/night-stage2] [--url http://localhost:5173/] [--standup]
// --standup: A is not rescued; waits for the cocoa mug to empty and presses the '일어나기' button instead.
// Starts the game server (TEACHER_PIN=0000, port 8787) and the vite dev server if they are not already up.
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { connect } from 'node:net';
import { resolve, join } from 'node:path';
import { chromium, type Page } from 'playwright';
import building from '../data/building.json' with { type: 'json' };
import { buildLayout, findPath, getRoom } from '../shared/layout.ts';
import type { BuildingDef, FloorId } from '../shared/types.ts';

const root = resolve(import.meta.dirname, '..');
const arg = (name: string, def: string) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1]! : def; };
const out = resolve(process.cwd(), arg('out', join(root, 'tools', 'out', 'night-stage2')));
const base = arg('url', 'http://localhost:5173/');
const standup = process.argv.includes('--standup');
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const layout = buildLayout(building as unknown as BuildingDef);
const hold = getRoom(layout, (building as unknown as BuildingDef).holdRoomId)!;

const procs: ChildProcess[] = [];
function stopAll(): void {
  for (const p of procs) if (p.pid !== undefined) {
    if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(p.pid), '/T', '/F'], { stdio: 'ignore' });
    else p.kill('SIGTERM');
  }
}
process.on('exit', stopAll);
const httpUp = async (url: string) => { try { return (await fetch(url, { signal: AbortSignal.timeout(1500) })).ok; } catch { return false; } };
const portUp = (port: number) => new Promise<boolean>(res => {
  const s = connect(port, '127.0.0.1').once('connect', () => { s.destroy(); res(true); }).once('error', () => res(false));
});
async function ensureServers(): Promise<void> {
  if (!(await portUp(8787))) {
    procs.push(spawn('npx tsx server/src/index.ts', [], { cwd: root, stdio: 'ignore', shell: true, env: { ...process.env, TEACHER_PIN: '0000', PORT: '8787' } }));
    for (let i = 0; i < 100 && !(await portUp(8787)); i++) await sleep(200);
  }
  if (!(await httpUp(base))) {
    procs.push(spawn('npm run dev -w client', [], { cwd: root, stdio: 'ignore', shell: true }));
    for (let i = 0; i < 150 && !(await httpUp(base)); i++) await sleep(200);
  }
}

const errors: Record<string, string[]> = {};
function watch(page: Page, name: string): Page {
  errors[name] = [];
  page.on('console', m => { if (m.type() === 'error') errors[name]!.push(m.text()); });
  page.on('pageerror', e => errors[name]!.push(String(e)));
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
const walk = (p: Page, pts: { floor: FloorId; pos: { x: number; z: number } }[]) => p.evaluate(async (route) => {
  const d = (window as unknown as { __sehwa: Dbg }).__sehwa;
  for (const q of route) {
    let guard = 0;
    for (;;) {
      const dx = q.pos.x - d.player.pos.x, dz = q.pos.z - d.player.pos.z, dist = Math.hypot(dx, dz);
      const same = q.floor === d.player.floorId;
      if (same && dist < 0.05) break;
      const step = same ? Math.min(dist, 0.3) : 0;
      d.night.place({ f: q.floor, x: same ? d.player.pos.x + dx / dist * step : q.pos.x, z: same ? d.player.pos.z + dz / dist * step : q.pos.z, yaw: same ? Math.atan2(-dx, -dz) : null });
      await new Promise(r => setTimeout(r, 85));
      if (++guard > 3000) return false;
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
await ensureServers();
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--hide-scrollbars'] });
let exit = 0;
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  const teacher = watch(await ctx.newPage(), 'teacher');
  await teacher.goto(`${base}?teacher=1`);
  await teacher.fill('[name=pin]', '0000');
  await teacher.click('form .key');
  await teacher.waitForSelector('.desk .code');
  await sleep(300);
  const room = (await teacher.textContent('.desk .code'))!.trim();
  console.log('room', room);

  const enter = async (name: string) => {
    const page = watch(await ctx.newPage(), name);
    await page.goto(`${base}?mode=lobby&debug=1`);
    await page.fill('[name=room]', room);
    await page.fill('[name=nickname]', name);
    await page.click('form .key');
    await page.waitForSelector('.lobby canvas');
    return page;
  };
  const A = await enter("A");
  const B = await enter("B");
  await sleep(800);
  await A.screenshot({ path: join(out, 'a-day.png') });
  for (let i = 0; i < 2; i++) {
    await teacher.click('.unassigned button >> nth=0');
    await teacher.click('dialog .key:has-text("1조")');
    await sleep(400);
  }
  await teacher.click('header .key.amber');
  check(await until('night active', async () => (await state(A))?.active === true && (await state(B))?.active === true, 60000), 'day -> night on both tabs');
  await sleep(3500);
  await A.screenshot({ path: join(out, 'a-night.png') });
  const sa = (await state(A))!, sb = (await state(B))!;
  check(sa.f === '5F' && sb.f === '5F', `both on 5F (${sa.f}, ${sb.f})`);
  check(sa.snapP >= 1 && sb.snapP >= 1, `snapshots carry the other student (${sa.snapP}, ${sb.snapP})`);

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

  // A and B walk toward each other (nav route, like real students) and should see each other
  const aPos0 = (await state(A))!, bPos0 = (await state(B))!;
  const midX = (aPos0.x + bPos0.x) / 2;
  const [ra, rb] = await Promise.all([
    routeTo(A, { floor: '5F', pos: { x: midX + (aPos0.x < bPos0.x ? -1.5 : 1.5), z: 0 } }),
    routeTo(B, { floor: '5F', pos: { x: midX + (aPos0.x < bPos0.x ? 1.5 : -1.5), z: 0 } }),
  ]);
  await Promise.all([ra ? walk(A, ra) : 0, rb ? walk(B, rb) : 0]);
  await sleep(1000);
  const ra1 = await rec(A), rb1 = await rec(B);
  check(ra1.seen >= 1 && rb1.seen >= 1, `A and B draw each other (A saw ${ra1.seen}, B saw ${rb1.seen})`);
  await A.screenshot({ path: join(out, 'a-sees-b.png') });
  await B.screenshot({ path: join(out, 'b-sees-a.png') });

  // B hides in the nearest hiding spot on 5F (server-side hide); A seeks the chaser as soon as it is in view
  const bNow = (await state(B))!;
  const spots = layout.floors.find(f => f.id === '5F')!.hideSpots;
  const spot = spots.reduce((m, h) => Math.hypot(h.pos.x - bNow.x, h.pos.z - bNow.z) < Math.hypot(m.pos.x - bNow.x, m.pos.z - bNow.z) ? h : m);
  const toSpot = await routeTo(B, { floor: '5F', pos: spot.pos });
  if (toSpot) await walk(B, toSpot);
  await B.evaluate((id) => (window as unknown as { __sehwa: Dbg }).__sehwa.net.send({ t: 'hide', spot: id }), spot.id);
  await A.evaluate(() => {
    const d = (window as unknown as { __sehwa: Dbg }).__sehwa;
    setInterval(() => {
      const c = d.remote.chaserInfo;
      if (c && !d.night.caught) { d.player.yaw = Math.atan2(-(c.x - d.player.pos.x), -(c.z - d.player.pos.z)); d.input.kbY = 1; } else d.input.kbY = 0;
    }, 100);
  });
  const caught = await until('A caught', async () => (await state(A))!.caught, 6 * 60000);
  const ra2 = await rec(A);
  check(ra2.chaser, 'A saw the chaser in a server snap');
  check(ra2.edge, 'edge squeeze was on while A was the target');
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
    await until('chaser far from B', async () => { const c = (await state(B))!.chaser; const b = (await state(B))!; return !c || Math.hypot(c.x - b.x, c.z - b.z) > 30; }, 60000);
    await B.evaluate(() => (window as unknown as { __sehwa: Dbg }).__sehwa.net.send({ t: 'hide', spot: null }));
    const toHold = await routeTo(B, { floor: hold.floor, pos: { x: (hold.rect.x0 + hold.rect.x1) / 2, z: (hold.rect.z0 + hold.rect.z1) / 2 } });
    if (toHold) await walk(B, toHold);
    await sleep(1200);
    await B.screenshot({ path: join(out, 'b-in-hold.png') });
    // find A's seat from B's snapshot and stand beside it
    const mate = await B.evaluate(() => {
      const d = (window as unknown as { __sehwa: Dbg }).__sehwa;
      return d.remote.snapshot?.p.find(t => t[4] === 2) ?? null;
    });
    if (mate) await walk(B, [{ floor: hold.floor, pos: { x: mate[1]! - 0.8, z: mate[2]! } }]);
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
  }
  await sleep(1500);
  await A.screenshot({ path: join(out, 'a-released.png') });
  const fin = (await state(A))!;
  check(!fin.caught && fin.f === hold.floor, `A free again at the waiting room door (${fin.f})`);

  await teacher.screenshot({ path: join(out, 'teacher.png') });
  await teacher.click('header .key >> nth=2');
  await sleep(800);
  check(Object.values(errors).every(e => e.length === 0), `console errors 0 (${JSON.stringify(Object.fromEntries(Object.entries(errors).filter(([, e]) => e.length)))})`);
  writeFileSync(join(out, 'result.txt'), results.join('\n') + '\n');
  if (results.some(r => r.startsWith('FAIL'))) exit = 1;
} catch (e) {
  console.error(e);
  exit = 1;
} finally {
  await browser.close();
  stopAll();
}
process.exit(exit);
