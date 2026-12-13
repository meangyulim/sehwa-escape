// 가구 뚫림 회귀 점검 (T3-49). npx tsx tools/walkthrough-check.ts [--floors B1,1F,...] [--n 40] [--seed 1] [--json out.json]
// 진짜 게임 경로(?mode=solo&chaser=0&debug=1)의 PlayerController 로, 층마다 가구 충돌 상자(world.colliders)를 무작위 n개 골라
// 네 방향 바깥 빈 자리에서 1.5초 걸어 밀어 본다. 상자 안으로 0.1 m 넘게 들어가면 실패. 전 층 표 + 상자 유무에 따른 player.update 시간.
// 덤(T3-52): 교무부장님 길(layout.nav 이웃 선을 서버 furniture.ts detour 로 가구를 돌아가게 한 것)이 이 층 가구 상자를 가로지르는 곳
// (실패로 센다), 서버가 읽는 data/footprints.json 이 이 상자들과 다른 개수(다르면 npx tsx tools/footprints.ts).
// 교무부장님 길이 0 이 아니면 대개 footprints.json 이 오래된 것이다.
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { LAYOUT } from '../server/src/data';
import { detour, insideFurniture } from '../server/src/furniture';
import type { FloorId, Vec2 } from '../shared/types';
import type { PlayerController } from '../client/src/player/controller';
import type { InputState } from '../client/src/player/input';
import type { World } from '../client/src/world/types';

const root = resolve(import.meta.dirname, '..');
const arg = (n: string, d: string): string => { const i = process.argv.indexOf(`--${n}`); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1]! : d; };
const base = arg('url', 'http://localhost:5173/');
const floors = arg('floors', 'B1,1F,2F,3F,4F,5F,6F').split(',');
const N = Number(arg('n', '40')), SEED = Number(arg('seed', '1'));
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function isUp(url: string): Promise<boolean> { try { return (await fetch(url, { signal: AbortSignal.timeout(1500) })).ok; } catch { return false; } }
let dev: ChildProcess | null = null;
function stopDev(): void { if (dev?.pid !== undefined) { if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(dev.pid), '/T', '/F'], { stdio: 'ignore' }); else dev.kill('SIGTERM'); } dev = null; }
process.on('exit', stopDev);

interface Fail { box: number[]; dir: string; depth: number; at: [number, number] }
interface FloorResult { boxes: number; tried: number; pushes: number; skipped: number; fails: Fail[]; msWith: number; msWithout: number; nav: string[]; stale: number }

/** 페이지 안에서 돈다(직렬화되어 넘어간다). 바깥 변수 쓰지 말 것 */
function probe(o: { n: number; seed: number }): Omit<FloorResult, 'nav'> & { raw: number[][] } {
  type V = { x: number; z: number };
  type Bx = { min: { x: number; y: number; z: number }; max: { x: number; y: number; z: number } };
  const w = window as unknown as { __sehwa: { player: PlayerController; world: World; input: InputState } };
  const { player, world, input } = w.__sehwa;
  const R = 0.3, STEP = 0.2, TOP = 1.5;
  const boxes: Bx[] = world.colliders();
  const walls: readonly { a: V; b: V }[] = world.walls();
  const fid = world.floorId;
  const g = (x: number, z: number): number => world.groundAt(x, z);
  const inBand = (b: Bx, y: number): boolean => b.max.y > y + STEP && b.min.y < y + TOP;
  const boxDist = (p: V, b: Bx): number => {
    const cx = Math.max(b.min.x, Math.min(p.x, b.max.x)), cz = Math.max(b.min.z, Math.min(p.z, b.max.z));
    const d = Math.hypot(p.x - cx, p.z - cz);
    if (d > 0) return d;
    return -Math.min(p.x - b.min.x, b.max.x - p.x, p.z - b.min.z, b.max.z - p.z);   // 안: 음수(가장 가까운 면까지)
  };
  const segDist = (p: V, s: { a: V; b: V }): number => {
    const dx = s.b.x - s.a.x, dz = s.b.z - s.a.z, l2 = dx * dx + dz * dz;
    const t = l2 ? Math.max(0, Math.min(1, ((p.x - s.a.x) * dx + (p.z - s.a.z) * dz) / l2)) : 0;
    return Math.hypot(p.x - (s.a.x + t * dx), p.z - (s.a.z + t * dz));
  };
  let seed = o.seed >>> 0 || 1;
  const rnd = (): number => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  // 몸 높이에 걸리는 상자만 후보
  const cand = boxes.map((b, i) => i).filter((i) => { const b = boxes[i]!; return inBand(b, g((b.min.x + b.max.x) / 2, (b.min.z + b.max.z) / 2)); });
  const pick: number[] = [];
  while (pick.length < Math.min(o.n, cand.length)) { const k = cand[Math.floor(rnd() * cand.length)]!; if (!pick.includes(k)) pick.push(k); }
  const dirs: [string, number, number][] = [['+x', 1, 0], ['-x', -1, 0], ['+z', 0, 1], ['-z', 0, -1]];
  const fails: Fail[] = [];
  let pushes = 0, skipped = 0, ms = 0, frames = 0;
  const walk = (start: V, yaw: number): V => {
    player.teleport(fid, start); player.yaw = yaw; player.pitch = 0;
    input.kbX = 0; input.kbY = 1; input.runHeld = false; input.runLatched = false;
    for (let f = 0; f < 90; f++) { const t0 = performance.now(); player.update(1 / 60); ms += performance.now() - t0; frames++; }
    input.kbY = 0;
    return { x: player.pos.x, z: player.pos.z };
  };
  for (const i of pick) {
    const b = boxes[i]!;
    const cx = (b.min.x + b.max.x) / 2, cz = (b.min.z + b.max.z) / 2;
    const y = g(cx, cz);
    for (const [name, nx, nz] of dirs) {
      // 그 면 가운데에서 바깥으로 0.65 m(반지름 + 여유) 떨어진 빈 자리
      const s: V = { x: nx ? (nx > 0 ? b.max.x : b.min.x) + nx * (R + 0.35) : cx, z: nz ? (nz > 0 ? b.max.z : b.min.z) + nz * (R + 0.35) : cz };
      const free = Math.abs(g(s.x, s.z) - y) < 0.1
        && boxes.every((c) => !inBand(c, y) || boxDist(s, c) >= R + 0.02)
        && walls.every((wl) => segDist(s, wl) >= R + 0.02)
        && world.roomAt(s.x, s.z).type !== 'stair';
      if (!free) { skipped++; continue; }
      pushes++;
      const end = walk(s, Math.atan2(nx, nz));   // 앞 = (-sin yaw, -cos yaw) = 상자 쪽(-n)
      const d = boxDist(end, b);
      if (d < R - 0.1) fails.push({ box: [b.min.x, b.min.z, b.max.x, b.max.z].map((v) => Math.round(v * 100) / 100), dir: name, depth: Math.round((R - d) * 100) / 100, at: [Math.round(end.x * 100) / 100, Math.round(end.z * 100) / 100] });
    }
  }
  const msWith = ms / Math.max(1, frames);
  // 비교: 가구 상자 없이 같은 걷기(옛 동작) — 한 상자 네 방향만 다시 걸어 update 시간만 잰다
  const terrain = { groundAt: world.groundAt.bind(world), stairLink: world.stairLink.bind(world) };
  player.setTerrain(terrain); ms = 0; frames = 0;
  for (const i of pick.slice(0, 10)) { const b = boxes[i]!; walk({ x: b.max.x + 0.65, z: (b.min.z + b.max.z) / 2 }, Math.atan2(1, 0)); }
  const msWithout = ms / Math.max(1, frames);
  player.setTerrain(world);
  return { boxes: boxes.length, tried: pick.length, pushes, skipped, fails, msWith, msWithout, raw: cand.map((k) => { const c = boxes[k]!; return [c.min.x, c.min.y, c.min.z, c.max.x, c.max.y, c.max.z]; }) };
}

/** 교무부장님 길(nav 이웃 선 → 서버 detour)이 몸 높이 상자를 0.15 m 넘게 가로지르는 곳(같은 층·같은 높이 노드끼리).
 *  가구 안 노드에서는 출발하지 않는다(교무부장님은 그 노드 대신 가장 가까운 빈 자리에 선다) */
function navCross(fid: string, raw: number[][]): string[] {
  const layout = LAYOUT, f = fid as FloorId;
  const nodes = layout.nav.filter((n) => n.floor === fid && !n.dy);
  const byId = new Map(layout.nav.map((n) => [n.id, n]));
  const fl = layout.floors.find((q) => q.id === fid)!;
  const roomOf = (x: number, z: number): string => fl.rooms.find((r) => x >= r.rect.x0 && x <= r.rect.x1 && z >= r.rect.z0 && z <= r.rect.z1)?.id ?? '복도';
  const hit = new Map<string, number>();
  const seen = new Set<string>();
  const crosses = (p: Vec2, q: Vec2, c: number[]): boolean => {
    const L = Math.hypot(q.x - p.x, q.z - p.z), n = Math.ceil(L / 0.1);
    for (let k = 0; k <= n; k++) {
      const x = p.x + ((q.x - p.x) * k) / n, z = p.z + ((q.z - p.z) * k) / n;
      if (x > c[0]! + 0.15 && x < c[3]! - 0.15 && z > c[2]! + 0.15 && z < c[5]! - 0.15) return true;
    }
    return false;
  };
  for (const a of nodes) for (const id of a.links) {
    const b = byId.get(id);
    if (!b || b.floor !== fid || b.dy) continue;
    const key = a.id < b.id ? `${a.id}-${b.id}` : `${b.id}-${a.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const start = insideFurniture(layout, f, a.pos) ? detour(layout, [{ floor: f, pos: b.pos }, { floor: f, pos: a.pos }]).at(-1)!.pos : a.pos;
    const path = detour(layout, [{ floor: f, pos: start }, { floor: f, pos: b.pos }]);
    for (const c of raw) {
      let inside = false;
      for (let k = 1; k < path.length && !inside; k++) inside = crosses(path[k - 1]!.pos, path[k]!.pos, c);
      if (inside) { const r = roomOf((c[0]! + c[3]!) / 2, (c[2]! + c[5]!) / 2); hit.set(r, (hit.get(r) ?? 0) + 1); }
    }
  }
  return [...hit.entries()].sort((p, q) => q[1] - p[1]).map(([r, k]) => `${r} ${k}`);
}

/** 이 층 몸 높이 상자 중 data/footprints.json 에 같은 사각형(0.02 m 안)이 없는 개수 + 그 반대 개수 */
function staleCount(fid: string, raw: number[][]): number {
  const fp = LAYOUT.furniture?.[fid as FloorId] ?? [];
  const near = (c: number[], f: { x0: number; z0: number; x1: number; z1: number }) =>
    Math.abs(c[0]! - f.x0) < 0.02 && Math.abs(c[2]! - f.z0) < 0.02 && Math.abs(c[3]! - f.x1) < 0.02 && Math.abs(c[5]! - f.z1) < 0.02;
  return raw.filter((c) => !fp.some((f) => near(c, f))).length + fp.filter((f) => !raw.some((c) => near(c, f))).length;
}

if (!(await isUp(base))) {
  dev = spawn('npm run dev -w client', [], { cwd: root, stdio: 'ignore', shell: true });
  for (let i = 0; i < 150 && !(await isUp(base)); i++) await sleep(200);
}
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11'] });
const report: Record<string, FloorResult> = {};
let failed = 0;
try {
  const ctx = await browser.newContext({ viewport: { width: 640, height: 400 } });
  await ctx.addInitScript('window.__name = (f) => f');   // tsx(esbuild keepNames) 가 넘긴 함수 안에 __name 호출을 넣는다
  for (const f of floors) {
    const page = await ctx.newPage();
    const errs: string[] = [];
    page.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
    await page.goto(`${base}?mode=solo&chaser=0&floor=${f}&debug=1&q=low`, { waitUntil: 'load' });
    try {
      await page.waitForFunction((fid) => { const s = (window as unknown as { __sehwa?: { night: { active: boolean }; world: { floorId: string; colliders(): unknown[] } } }).__sehwa; return !!s && s.night.active && s.world.floorId === fid && s.world.colliders().length > 0; }, f, { timeout: 90_000 });
    } catch { console.log(`${f}  시간 초과(밤이 시작되지 않음) ${errs.join(' | ')}`); failed++; await page.close(); continue; }
    const r = await page.evaluate(probe, { n: N, seed: SEED + f.charCodeAt(0) * 31 + f.charCodeAt(1) });
    await page.close();
    const res: FloorResult = { ...r, nav: navCross(f, r.raw), stale: staleCount(f, r.raw) };
    delete (res as unknown as { raw?: unknown }).raw;
    report[f] = res;
    failed += res.fails.length + errs.length + res.nav.length;
    console.log(`${f.padEnd(3)} 상자 ${String(res.boxes).padStart(4)}  고른 것 ${res.tried}  밀기 ${String(res.pushes).padStart(3)}  (빈 자리 없어 건너뜀 ${res.skipped})  뚫림 ${res.fails.length}  update ${res.msWithout.toFixed(3)} → ${res.msWith.toFixed(3)} ms  오류 ${errs.length}`);
    for (const x of res.fails) console.log(`     뚫림 ${x.dir} 깊이 ${x.depth} m  상자 x ${x.box[0]}..${x.box[2]} z ${x.box[1]}..${x.box[3]}  끝 (${x.at.join(', ')})`);
    for (const e of errs) console.log(`     오류 ${e}`);
    if (res.nav.length) console.log(`     교무부장님 길이 가구를 가로지르는 곳: ${res.nav.join(', ')}`);
    if (res.stale) console.log(`     data/footprints.json 과 다른 상자 ${res.stale}개 → npx tsx tools/footprints.ts`);
  }
} finally { await browser.close(); stopDev(); }
const jo = arg('json', '');
if (jo) writeFileSync(jo, JSON.stringify(report, null, 1));
console.log(failed ? `실패 ${failed}` : '통과');
process.exit(failed ? 1 : 0);
