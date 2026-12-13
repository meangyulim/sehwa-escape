// 전 층 화면 결함 검수용 고정 시점 캡처 (T3-31). npx tsx tools/floor-review-capture.ts [--out <폴더>] [--jobs 2] [--floors B1,2F] [--dry]
// building.json 레이아웃에서 시점을 자동으로 고른다(층마다 복도 양 끝·계단 입구·교실 앞뒤·특별실·교무실·화장실, 2.5/3.5/4.5층 반층 방).
// 밤 기본, 낮(tod=day)은 3층·5층만. 1280x800 고품질. 64장 이하. 파일명 {층}-{장소}-{방향}-{시간}.png, 같은 폴더 manifest.json.
// 시점이 벽에 박히면 아래 pick* 함수의 좌표 오프셋만 고친다. 게임 코드는 건드리지 않는다.
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { chromium } from 'playwright';
import { annexEdge, buildLayout, floorExtent } from '../shared/layout';
import type { FloorId, FloorLayout, RoomLayout } from '../shared/types';

const root = resolve(import.meta.dirname, '..');
const arg = (n: string, d: string): string => { const i = process.argv.indexOf(`--${n}`); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1]! : d; };
const out = resolve(arg('out', join(root, 'tools', 'out', 'floor-review')));
const jobs = Math.max(1, Number(arg('jobs', '2')));
const only = process.argv.includes('--floors') ? arg('floors', '').split(',') : null;
const dry = process.argv.includes('--dry');
const base = 'http://localhost:5173/';
const MAX_SHOTS = 64;
const PI = Math.PI;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function isUp(url: string): Promise<boolean> { try { return (await fetch(url, { signal: AbortSignal.timeout(1500) })).ok; } catch { return false; } }
let dev: ChildProcess | null = null;
function stopDev(): void { if (dev?.pid !== undefined) { if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(dev.pid), '/T', '/F'], { stdio: 'ignore' }); else dev.kill('SIGTERM'); dev = null; } }
process.on('exit', stopDev);

interface Shot { file: string; floor: FloorId; label: string; place: string; dir: string; time: 'night' | 'day'; x: number; z: number; y: number; yaw: number; pitch: number; room?: string }
const layout = buildLayout(JSON.parse(readFileSync(join(root, 'data', 'building.json'), 'utf8')));
const r2 = (n: number): number => Math.round(n * 100) / 100;
/** yaw 0 = 북(-z), π/2 = 서(-x), -π/2 = 동(+x), π = 남(+z) */
const yawTo = (fx: number, fz: number, tx: number, tz: number): number => Math.atan2(-(tx - fx), -(tz - fz));
const dirName = (yaw: number): string => {
  const f = { x: -Math.sin(yaw), z: -Math.cos(yaw) };   // 바라보는 방향
  const a = Math.atan2(f.x, -f.z) * 180 / PI;            // 0 = 북, 90 = 동
  const names = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return names[((Math.round(a / 45) % 8) + 8) % 8]!;
};

const isMezz = (r: RoomLayout): boolean => (r.dy ?? 0) > 0;
const wide = (r: RoomLayout): boolean => r.rect.z0 < -1.4 && r.rect.z1 > 1.4;   // 복도까지 차지하는 방(학습실 등)
const south = (r: RoomLayout): boolean => r.rect.z0 >= 1.4 && !isMezz(r);
const north = (r: RoomLayout): boolean => r.rect.z1 <= -1.4 && !isMezz(r);
const named = (r: RoomLayout): boolean => !r.name.includes('이름 없음');
const SPECIAL_ORDER = ['lab', 'library', 'music', 'art', 'computer', 'study', 'health', 'edutech', 'broadcast', 'av', 'lounge', 'store', 'room'];

function build(): Shot[] {
  const shots: Shot[] = [];
  const add = (fl: FloorLayout, floorLabel: string, place: string, x: number, z: number, yaw: number, time: 'night' | 'day', room?: RoomLayout, y = 0, pitch = -0.08): void => {
    const dir = dirName(yaw);
    shots.push({ file: `${floorLabel}-${place}-${dir}-${time}.png`, floor: fl.id, label: floorLabel, place, dir, time, x: r2(x), z: r2(z), y, yaw: r2(yaw), pitch, room: room?.id });
  };
  for (const fl of layout.floors) {
    if (only && !only.includes(fl.id)) continue;
    const id = fl.id;
    const solid = fl.rooms.filter((r) => !isMezz(r) && r.type !== 'elevator' && r.type !== 'exit' && r.type !== 'locked' && named(r));
    // 복도 시작: 서쪽 끝 방(복도까지 차지)이 있으면 그 뒤에서
    const westEnd = Math.max(2.5, annexEdge(fl) > 0 ? annexEdge(fl) + 1.5 : 0, ...fl.rooms.filter((r) => !isMezz(r) && wide(r) && r.rect.x0 < 1 && r.rect.x1 < 40).map((r) => r.rect.x1 + 1.5));
    const eastEnd = floorExtent(fl) - 2.5;
    // 1) 복도 양 끝 / 계단 입구 (모든 층)
    add(fl, id, 'hall-w', westEnd, 0.2, -PI / 2, 'night');
    add(fl, id, 'hall-e', eastEnd, 0.2, PI / 2, 'night');
    add(fl, id, 'stair', 15.5, 0.2, 0, 'night');
    // 2) 교실 앞뒤(가운데쯤 교실 하나)
    const cls = solid.filter((r) => south(r) && r.type === 'classroom');
    const rest: (() => void)[] = [];
    let classRoom: RoomLayout | undefined;
    if (cls.length) {
      const c = cls[Math.floor(cls.length / 2)]!;
      classRoom = c;
      const zc = (c.rect.z0 + c.rect.z1) / 2;
      rest.push(() => add(fl, id, `cls-${c.id}`, c.rect.x0 + 0.9, zc, -PI / 2, 'night', c));
      rest.push(() => add(fl, id, `cls-${c.id}`, c.rect.x1 - 0.9, zc, PI / 2, 'night', c));
    }
    // 3) 특별실(종류가 다른 둘) — 모서리에서 방 가운데를 본다
    const specials = solid.filter((r) => (south(r) || wide(r)) && r.type !== 'classroom' && r.type !== 'office' && r.type !== 'wc' && r.type !== 'storage');
    const used = new Set<string>();
    const pickSpecial = (): RoomLayout | undefined => {
      for (const t of SPECIAL_ORDER) {
        if (used.has(t)) continue;
        const r = specials.find((s) => s.type === t);
        if (r) { used.add(t); return r; }
      }
      return undefined;
    };
    const corner = (r: RoomLayout, place: string): void => {
      const cx = (r.rect.x0 + r.rect.x1) / 2, cz = (r.rect.z0 + r.rect.z1) / 2;
      const px = r.rect.x0 + 0.9, pz = wide(r) ? r.rect.z1 - 0.9 : r.rect.z0 + 0.9;
      add(fl, id, `${place}-${r.id}`, px, pz, yawTo(px, pz, cx, cz), 'night', r);
    };
    const s1 = pickSpecial();
    if (s1) rest.push(() => corner(s1, 'sp'));
    // 4) 교무실, 5) 화장실(북쪽 방), 6) 두 번째 특별실, 7) 북쪽 그 밖의 방, 8) 두 번째 교무실
    const office = solid.filter((r) => south(r) && r.type === 'office');
    if (office[0]) rest.push(() => corner(office[0]!, 'office'));
    const wcs = solid.filter((r) => north(r) && (r.type === 'wc' || r.type === 'lounge'));
    if (wcs[0]) rest.push(() => corner(wcs[0]!, 'wc'));
    const s2 = pickSpecial();
    if (s2) rest.push(() => corner(s2, 'sp'));
    const northOther = solid.filter((r) => north(r) && r.type !== 'wc' && r !== wcs[0]);
    if (northOther[0]) rest.push(() => corner(northOther[0]!, 'nr'));
    if (office[1]) rest.push(() => corner(office[1]!, 'office'));
    const want = id === '6F' ? 5 : 8;
    for (const f of rest.slice(0, want - 3)) f();
    // 낮 검수: 3층·5층 복도 + 교실
    if (id === '3F' || id === '5F') {
      add(fl, id, 'hall-w', westEnd, 0.2, -PI / 2, 'day');
      if (classRoom) add(fl, id, `cls-${classRoom.id}`, classRoom.rect.x0 + 0.9, (classRoom.rect.z0 + classRoom.rect.z1) / 2, -PI / 2, 'day', classRoom);
    }
    // 반층 방(2.5·3.5·4.5층): 입구에서 안쪽, 서쪽 벽에서 동쪽
    for (const m of fl.rooms.filter(isMezz)) {
      const lab = `${Number(id[0]) + 0.5}F`;
      const doorX = m.doors[0]?.pos.x ?? (m.rect.x0 + m.rect.x1) / 2;
      add(fl, lab, `${m.type}-in`, doorX, m.rect.z1 - 1.0, 0, 'night', m, m.dy ?? 0, -0.05);
      add(fl, lab, `${m.type}-far`, m.rect.x0 + 1.2, (m.rect.z0 + m.rect.z1) / 2, -PI / 2, 'night', m, m.dy ?? 0, -0.05);
    }
  }
  return shots;
}

const shots = build();
if (shots.length > MAX_SHOTS) { console.error(`장수 초과: ${shots.length} > ${MAX_SHOTS}`); process.exit(2); }
if (dry) { for (const s of shots) console.log(s.file, s.x, s.z, s.y, s.yaw); console.log(`${shots.length}장`); process.exit(0); }

mkdirSync(out, { recursive: true });
for (const f of readdirSync(out)) if (f.endsWith('.png')) rmSync(join(out, f));
if (!(await isUp(base))) { dev = spawn('npm run dev -w client', [], { cwd: root, stdio: 'ignore', shell: true }); for (let i = 0; i < 150 && !(await isUp(base)); i++) await sleep(200); }
const t0 = Date.now();
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--hide-scrollbars'] });
interface Result extends Shot { errors: string[]; stats: unknown; ms: number }
const results: Result[] = [];
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  const queue = shots.slice();
  const worker = async (): Promise<void> => {
    for (let s = queue.shift(); s; s = queue.shift()) {
      const t = Date.now();
      const page = await ctx.newPage();
      const e: string[] = [];
      page.on('console', (m) => { if (m.type() === 'error') e.push(m.text()); });
      page.on('pageerror', (er) => e.push(er.message));
      const q = new URLSearchParams({ mode: 'world', floor: s.floor, x: String(s.x), z: String(s.z), yaw: String(s.yaw), pitch: String(s.pitch), y: String(s.y), q: 'high', shot: '1', tod: s.time });
      await page.goto(`${base}?${q.toString()}`, { waitUntil: 'load' });
      try { await page.waitForFunction('window.__ready === true', undefined, { timeout: 90_000 }); } catch { e.push('timeout: __ready'); }
      await sleep(1200);
      await page.screenshot({ path: join(out, s.file) });
      const stats = await page.evaluate(() => (window as unknown as { __stats?: object }).__stats ?? null);
      results.push({ ...s, errors: e, stats, ms: Date.now() - t });
      console.log(s.file, e.length ? `오류 ${e.length}` : 'ok');
      await page.close();
    }
  };
  await Promise.all(Array.from({ length: jobs }, worker));
} finally { await browser.close(); stopDev(); }
results.sort((a, b) => a.file.localeCompare(b.file));
const errTotal = results.reduce((n, r) => n + r.errors.length, 0);
writeFileSync(join(out, 'manifest.json'), JSON.stringify({
  generated: new Date().toISOString(), viewport: '1280x800', quality: 'high', count: results.length, consoleErrors: errTotal, seconds: Math.round((Date.now() - t0) / 1000),
  note: 'x,z = 월드 좌표(m), y = 층 바닥 위 발 높이(반층 방은 +1.8), yaw 0=북 π/2=서 -π/2=동 π=남, label = 화면에 보이는 층(2.5F 등은 2F 월드의 반층 방)',
  shots: results.map((r) => ({ file: r.file, floor: r.label, world_floor: r.floor, place: r.place, dir: r.dir, time: r.time, room: r.room ?? null, x: r.x, z: r.z, y: r.y, yaw: r.yaw, pitch: r.pitch, console_errors: r.errors, ms: r.ms })),
}, null, 2));
console.log(`저장: ${out} · ${results.length}장 · ${Math.round((Date.now() - t0) / 1000)}초 · 콘솔 오류 ${errTotal}건`);
