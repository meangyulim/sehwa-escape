// T3-52 확인 캡처: 혼자 해 보기(?mode=solo)에서 교무부장님이 3층 2-1반 책상 줄을 돌아서 학생에게 오는지.
//   npx tsx tools/chaser-furniture-capture.ts [--url http://localhost:5173/] [--out tools/out/t352]
// 학생을 교실 뒤 구석(18.0, 8.5)에 두고 교무부장님을 앞문 쪽 통로(10.6, 5.25)에 놓는다 → 보고 쫓아온다(직선이면 책상 두 줄을 뚫는다).
// 1인칭 화면 몇 장 + 위에서 본 발자취(책상 사각형·교무부장님 자취) PNG, 자취가 가구 안(가장자리 0.15m 뺀)을 지난 횟수를 찍는다.
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { LAYOUT } from '../server/src/data';
import { crossesFurniture } from '../server/src/furniture';

const root = resolve(import.meta.dirname, '..');
const arg = (n: string, d: string): string => { const i = process.argv.indexOf(`--${n}`); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1]! : d; };
const base = arg('url', 'http://localhost:5173/');
const out = resolve(arg('out', join(root, 'tools', 'out', 't352')));
mkdirSync(out, { recursive: true });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function isUp(url: string): Promise<boolean> { try { return (await fetch(url, { signal: AbortSignal.timeout(1500) })).ok; } catch { return false; } }
let dev: ChildProcess | null = null;
function stopDev(): void { if (dev?.pid !== undefined) { if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(dev.pid), '/T', '/F'], { stdio: 'ignore' }); else dev.kill('SIGTERM'); } dev = null; }
process.on('exit', stopDev);

const STUDENT = { x: 18.0, z: 8.5 }, CHASER_AT = { x: 10.6, z: 5.25 };
if (!(await isUp(base))) {
  dev = spawn('npm run dev -w client', [], { cwd: root, stdio: 'ignore', shell: true });
  for (let i = 0; i < 150 && !(await isUp(base)); i++) await sleep(200);
}
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11'] });
const trail: { x: number; z: number; mode: string }[] = [];
let crossings = 0;
try {
  const ctx = await browser.newContext({ viewport: { width: 960, height: 600 } });
  await ctx.addInitScript('window.__name = (f) => f');
  const page = await ctx.newPage();
  await page.goto(`${base}?mode=solo&floor=3F&difficulty=easy&debug=1&q=low`, { waitUntil: 'load' });
  await page.waitForFunction(() => { const w = window as unknown as { __sehwa?: { night: { active: boolean }; world: { floorId: string } }; __solo?: unknown }; return !!w.__solo && !!w.__sehwa?.night.active && w.__sehwa.world.floorId === '3F'; }, undefined, { timeout: 90_000 });
  // 학생을 교실 뒤 구석으로(서버 자리 → correct), 앞쪽을 보게
  await page.evaluate((s) => {
    type P = { yaw: number; pitch: number };
    const w = window as unknown as { __solo: { room: { players: Map<number, unknown>; place(p: unknown, s: unknown, why: string, now: number): void } }; __sehwa: { player: P } };
    const p = [...w.__solo.room.players.values()][0];
    w.__solo.room.place(p, { f: '3F', x: s.x, z: s.z, yaw: 0 }, 'spawn', Date.now());
  }, STUDENT);
  await sleep(1200);
  await page.evaluate(([s, c]) => {
    type P = { yaw: number; pitch: number };
    const w = window as unknown as { __solo: { room: { chasers: Map<number, Record<string, unknown>> } }; __sehwa: { player: P } };
    const dx = c!.x - s!.x, dz = c!.z - s!.z, d = Math.hypot(dx, dz);
    w.__sehwa.player.yaw = Math.atan2(-dx / d, -dz / d); w.__sehwa.player.pitch = -0.12;   // 앞 = (-sin, -cos)
    const ch = w.__solo.room.chasers.get(0)!;
    w.__solo.room.chasers.set(0, { ...ch, floor: '3F', pos: { x: c!.x, z: c!.z }, yaw: 0, lvl: 0, tasks: [], door: null, mode: 'PATROL', target: null, spot: null, pauseS: 0,
      lure: null, leaving: null, searchLeft: null, suspectAt: null, lastSeen: null, floorSince: (ch.t as number) });
  }, [STUDENT, CHASER_AT]);
  const t0 = Date.now();
  let shot = 0;
  while (Date.now() - t0 < 6000) {
    const c = await page.evaluate(() => { const w = window as unknown as { __solo: { room: { chasers: Map<number, { floor: string; pos: { x: number; z: number }; mode: string }> } } }; const c = w.__solo.room.chasers.get(0)!; return { f: c.floor, x: c.pos.x, z: c.pos.z, mode: c.mode }; });
    if (c.f === '3F') {
      const prev = trail[trail.length - 1];
      if (prev && crossesFurniture(LAYOUT, '3F', prev, c, 0.15)) crossings++;
      trail.push({ x: c.x, z: c.z, mode: c.mode });
    }
    if (Date.now() - t0 > shot * 1000) { await page.screenshot({ path: join(out, `solo-${shot}.png`) }); shot++; }
    await sleep(50);
  }
  // 위에서 본 자취
  const room = LAYOUT.floors.find((f) => f.id === '3F')!.rooms.find((r) => r.id === '2-1')!.rect;
  const S = 80, X = (x: number) => (x - room.x0 + 0.5) * S, Z = (z: number) => (z - room.z0 + 0.5) * S;
  const desks = (LAYOUT.furniture?.['3F'] ?? []).filter((f) => f.x1 > room.x0 && f.x0 < room.x1 && f.z1 > room.z0 && f.z0 < room.z1)
    .map((f) => `<rect x="${X(f.x0)}" y="${Z(f.z0)}" width="${(f.x1 - f.x0) * S}" height="${(f.z1 - f.z0) * S}" fill="${f.h >= 1.2 ? '#8a6' : '#c96'}" stroke="#333"/>`).join('');
  const line = trail.map((p) => `${X(p.x).toFixed(1)},${Z(p.z).toFixed(1)}`).join(' ');
  const W = (room.x1 - room.x0 + 1) * S, H = (room.z1 - room.z0 + 1) * S;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H + 40}" style="background:#fff;font:16px sans-serif">
<rect x="${X(room.x0)}" y="${Z(room.z0)}" width="${(room.x1 - room.x0) * S}" height="${(room.z1 - room.z0) * S}" fill="#f4f4f0" stroke="#000" stroke-width="3"/>${desks}
<polyline points="${line}" fill="none" stroke="#d22" stroke-width="4"/>
<circle cx="${X(CHASER_AT.x)}" cy="${Z(CHASER_AT.z)}" r="9" fill="#d22"/><circle cx="${X(STUDENT.x)}" cy="${Z(STUDENT.z)}" r="9" fill="#26c"/>
<text x="10" y="${H + 28}">3F 2-1반 위에서 · 빨강 = 교무부장님 자취(${trail.length}점, 가구 뚫음 ${crossings}) · 파랑 = 학생 · 갈색 = 낮은 가구 · 초록 = 키 큰 가구(1.2m 이상)</text></svg>`;
  writeFileSync(join(out, 'trail.svg'), svg);
  const p2 = await ctx.newPage();
  await p2.setContent(svg);
  await p2.locator('svg').screenshot({ path: join(out, 'trail.png') });
} finally { await browser.close(); stopDev(); }
const modes = [...new Set(trail.map((p) => p.mode))].join('→');
console.log(`자취 ${trail.length}점 · 상태 ${modes} · 가구 뚫음 ${crossings} · ${out}`);
process.exit(crossings || trail.length < 10 ? 1 : 0);
