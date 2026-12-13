// 방별 설명(T3-46)용 캡처: 교실·화장실·현관·엘리베이터·반층 방을 뺀 모든 방을 밤에 문에서 안쪽으로 한 장씩.
// npx tsx tools/room-brief-capture.ts [--out <폴더>] [--jobs 2] [--floors B1,2F] [--rooms 4f-music,2-3] [--q high|low] [--dry]
// --rooms: 그 방만(교실도 이름을 주면 찍는다, T5-2a 퍼즐 무대 10곳 검수)
// 각 장마다 화면 삼각형(renderer.info, 그림자 패스 포함)과 '이 방 안 삼각형'(방 사각형 안에 무게중심이 있는 삼각형 합, 벽 제외)을 manifest.json 에 남긴다.
// 층마다 첫 장에서 층 전체 삼각형(월드 안 모든 메시 × 인스턴스)도 잰다. 게임 코드는 건드리지 않는다.
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { chromium } from 'playwright';
import { buildLayout } from '../shared/layout';
import type { FloorId, RoomLayout } from '../shared/types';

const root = resolve(import.meta.dirname, '..');
const arg = (n: string, d: string): string => { const i = process.argv.indexOf(`--${n}`); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1]! : d; };
const out = resolve(arg('out', join(root, 'tools', 'out', 'room-briefs')));
const jobs = Math.max(1, Number(arg('jobs', '2')));
const only = process.argv.includes('--floors') ? arg('floors', '').split(',') : null;
const dry = process.argv.includes('--dry');
const rooms = process.argv.includes('--rooms') ? arg('rooms', '').split(',') : null;
const tier = arg('q', 'high');
const base = 'http://localhost:5173/';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function isUp(url: string): Promise<boolean> { try { return (await fetch(url, { signal: AbortSignal.timeout(1500) })).ok; } catch { return false; } }
let dev: ChildProcess | null = null;
function stopDev(): void { if (dev?.pid !== undefined) { if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(dev.pid), '/T', '/F'], { stdio: 'ignore' }); else dev.kill('SIGTERM'); dev = null; } }
process.on('exit', stopDev);

const SKIP = new Set(['classroom', 'wc', 'exit', 'elevator']);
const layout = buildLayout(JSON.parse(readFileSync(join(root, 'data', 'building.json'), 'utf8')));
const r2 = (n: number): number => Math.round(n * 100) / 100;
/** yaw 0 = 북(-z), π/2 = 서(-x), -π/2 = 동(+x), π = 남(+z) */
const yawTo = (fx: number, fz: number, tx: number, tz: number): number => Math.atan2(-(tx - fx), -(tz - fz));

interface Shot { file: string; floor: FloorId; room: string; name: string; type: string; rect: RoomLayout['rect']; x: number; z: number; yaw: number; pitch: number }
function build(): Shot[] {
  const shots: Shot[] = [];
  for (const fl of layout.floors) {
    if (only && !only.includes(fl.id)) continue;
    for (const r of fl.rooms) {
      if (rooms ? !rooms.includes(r.id) : (SKIP.has(r.type) || (r.dy ?? 0) > 0)) continue;
      const { x0, x1, z0, z1 } = r.rect;
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
      // 복도 쪽 문(z 가 0 에 가장 가까운 문) → 그 문에서 방 안쪽으로 0.7 m, 반대편 벽 앞 1.2 m 지점을 본다
      const d = [...r.doors].sort((a, b) => Math.abs(a.pos.z) - Math.abs(b.pos.z))[0];
      let px = cx, pz = cz, tx = cx, tz = cz;
      if (d) {
        const ex = [Math.abs(d.pos.x - x0), Math.abs(d.pos.x - x1)], ez = [Math.abs(d.pos.z - z0), Math.abs(d.pos.z - z1)];
        const m = Math.min(...ex, ...ez);
        if (m === ez[0]) { px = d.pos.x; pz = z0 + 0.7; tx = cx; tz = z1 - 1.2; }
        else if (m === ez[1]) { px = d.pos.x; pz = z1 - 0.7; tx = cx; tz = z0 + 1.2; }
        else if (m === ex[0]) { px = x0 + 0.7; pz = d.pos.z; tx = x1 - 1.2; tz = cz; }
        else { px = x1 - 0.7; pz = d.pos.z; tx = x0 + 1.2; tz = cz; }
      }
      // 매점: 동쪽 문 바로 안이 냉장고 몸통이라 문 북쪽 모서리에서 남서쪽(진열대·계산대)을 본다
      if (r.type === 'store') { px = x1 - 0.8; pz = z0 + 0.6; tx = x0 + 2; tz = z1 - 1.5; }
      // 3학년부 교무실(T3-46d): '한 가지'(동쪽 벽 대학 배치표)가 문에서 비스듬히 보이도록 첫 문 안에서 동쪽 벽 가운데를 본다
      if (r.id === '4f-g3-office') { tx = x1 - 0.3; tz = cz; }
      shots.push({ file: `${fl.id}-${r.id}.png`, floor: fl.id, room: r.id, name: r.name, type: r.type, rect: r.rect, x: r2(px), z: r2(pz), yaw: r2(yawTo(px, pz, tx, tz)), pitch: -0.14 });
    }
  }
  return shots;
}

const shots = build();
if (dry) { for (const s of shots) console.log(s.file, s.name, s.type, s.x, s.z, s.yaw); console.log(`${shots.length}장`); process.exit(0); }

mkdirSync(out, { recursive: true });
for (const f of readdirSync(out)) if (f.endsWith('.png')) rmSync(join(out, f));
if (!(await isUp(base))) { dev = spawn('npm run dev -w client', [], { cwd: root, stdio: 'ignore', shell: true }); for (let i = 0; i < 150 && !(await isUp(base)); i++) await sleep(200); }
const t0 = Date.now();
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--hide-scrollbars'] });
interface Result extends Shot { errors: string[]; calls: number; tris: number; roomTris: number; floorTris?: number; ms: number }
const results: Result[] = [];
const floorDone = new Set<string>();
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  await ctx.addInitScript('window.__name = (f) => f;');   // tsx(esbuild keepNames)가 page.evaluate 함수 안에 넣는 __name 도우미
  const queue = shots.slice();
  const worker = async (): Promise<void> => {
    for (let s = queue.shift(); s; s = queue.shift()) {
      const t = Date.now();
      const page = await ctx.newPage();
      const e: string[] = [];
      page.on('console', (m) => { if (m.type() === 'error') e.push(m.text()); });
      page.on('pageerror', (er) => e.push(er.message));
      const q = new URLSearchParams({ mode: 'world', floor: s.floor, x: String(s.x), z: String(s.z), yaw: String(s.yaw), pitch: String(s.pitch), q: tier, shot: '1', tod: 'night' });
      await page.goto(`${base}?${q.toString()}`, { waitUntil: 'load' });
      try { await page.waitForFunction('window.__ready === true', undefined, { timeout: 120_000 }); } catch { e.push('timeout: __ready'); }
      await sleep(1200);
      await page.screenshot({ path: join(out, s.file) });
      const wantFloor = !floorDone.has(s.floor); floorDone.add(s.floor);
      const m = await page.evaluate(([rect, wantFloor]) => {
        const w = window as unknown as { __stats?: { calls: number; tris: number }; __dbg?: { world: { root: import('three').Object3D; floorY: number } } };
        const st = w.__stats ?? { calls: 0, tris: 0 };
        const dbg = w.__dbg; if (!dbg) return { calls: st.calls, tris: st.tris, roomTris: -1, floorTris: -1 };
        const { x0, x1, z0, z1 } = rect as { x0: number; x1: number; z0: number; z1: number };
        const pad = 0.18, fy = dbg.world.floorY;
        const inRoom = (x: number, y: number, z: number): boolean => x > x0 + pad && x < x1 - pad && z > z0 + pad && z < z1 - pad && y > fy - 0.05 && y < fy + 3.4;
        let roomTris = 0, floorTris = 0;
        dbg.world.root.updateMatrixWorld(true);
        dbg.world.root.traverse((o) => {
          const mesh = o as import('three').Mesh & { isInstancedMesh?: boolean; count?: number; getMatrixAt?: (i: number, m: import('three').Matrix4) => void };
          if (!(mesh as { isMesh?: boolean }).isMesh || !mesh.geometry) return;
          const g = mesh.geometry, pos = g.getAttribute('position'); if (!pos) return;
          const idx = g.getIndex(); const nTri = (idx ? idx.count : pos.count) / 3;
          const M = mesh.matrixWorld.elements;
          const tf = (x: number, y: number, z: number, E: ArrayLike<number>): [number, number, number] => [E[0]! * x + E[4]! * y + E[8]! * z + E[12]!, E[1]! * x + E[5]! * y + E[9]! * z + E[13]!, E[2]! * x + E[6]! * y + E[10]! * z + E[14]!];
          if (mesh.isInstancedMesh && mesh.getMatrixAt) {
            g.computeBoundingBox(); const bb = g.boundingBox!; const c = [(bb.min.x + bb.max.x) / 2, (bb.min.y + bb.max.y) / 2, (bb.min.z + bb.max.z) / 2] as const;
            const im = new (mesh.matrixWorld.constructor as new () => import('three').Matrix4)();
            for (let i = 0; i < (mesh.count ?? 0); i++) {
              mesh.getMatrixAt(i, im); const p1 = tf(c[0], c[1], c[2], im.elements); const p = tf(p1[0], p1[1], p1[2], M);
              floorTris += nTri; if (inRoom(p[0], p[1], p[2])) roomTris += nTri;
            }
            return;
          }
          floorTris += nTri;
          const a = pos.array as ArrayLike<number>, at = (k: number): number => (idx ? idx.getX(k) : k);
          for (let t = 0; t < nTri; t++) {
            const i0 = at(t * 3) * 3, i1 = at(t * 3 + 1) * 3, i2 = at(t * 3 + 2) * 3;
            const p = tf((a[i0]! + a[i1]! + a[i2]!) / 3, (a[i0 + 1]! + a[i1 + 1]! + a[i2 + 1]!) / 3, (a[i0 + 2]! + a[i1 + 2]! + a[i2 + 2]!) / 3, M);
            if (inRoom(p[0], p[1], p[2])) roomTris++;
          }
        });
        return { calls: st.calls, tris: st.tris, roomTris, floorTris: wantFloor ? floorTris : undefined };
      }, [s.rect, wantFloor] as const);
      results.push({ ...s, errors: e, calls: m.calls, tris: m.tris, roomTris: m.roomTris, floorTris: m.floorTris, ms: Date.now() - t });
      console.log(s.file, `콜 ${m.calls} 화면 ${(m.tris / 1000).toFixed(1)}k 방 ${(m.roomTris / 1000).toFixed(1)}k`, m.floorTris ? `층 ${(m.floorTris / 1000).toFixed(0)}k` : '', e.length ? `오류 ${e.length}` : 'ok');
      await page.close();
    }
  };
  await Promise.all(Array.from({ length: jobs }, worker));
} finally { await browser.close(); stopDev(); }
results.sort((a, b) => a.file.localeCompare(b.file));
const errTotal = results.reduce((n, r) => n + r.errors.length, 0);
writeFileSync(join(out, 'manifest.json'), JSON.stringify({
  generated: new Date().toISOString(), viewport: '1280x800', quality: tier, time: 'night', count: results.length, consoleErrors: errTotal, seconds: Math.round((Date.now() - t0) / 1000),
  note: 'tris = 그 시점 한 프레임(그림자 패스 포함), roomTris = 방 사각형 안(벽 0.18m 안쪽, 바닥~3.4m) 무게중심 삼각형 합, floorTris = 그 층 월드 전체(보이든 말든) 삼각형 합',
  shots: results.map((r) => ({ file: r.file, floor: r.floor, room: r.room, name: r.name, type: r.type, x: r.x, z: r.z, yaw: r.yaw, pitch: r.pitch, calls: r.calls, tris: r.tris, roomTris: r.roomTris, floorTris: r.floorTris ?? null, console_errors: r.errors, ms: r.ms })),
}, null, 2));
console.log(`저장: ${out} · ${results.length}장 · ${Math.round((Date.now() - t0) / 1000)}초 · 콘솔 오류 ${errTotal}건`);
