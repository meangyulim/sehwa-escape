// T5-3 저사양 태블릿 프로파일 (Playwright + CDP). 운영 빌드를 vite preview 로 띄워 실제 게임 화면(?mode=solo)에서 fps를 잰다.
//   npx tsx tools/perf-profile.ts [--configs low:1,high:1,low:2] [--throttles 1,4] [--seconds 5] [--heap 300] [--no-build 1] [--only 5F-corridor,...]
// - configs = 품질:DPR. 기본 low:1(기준), high:1(비교), low:2(태블릿 실제 DPR; low 는 렌더 배율이 min(DPR,1)이라 low:1 과 같아야 한다)
// - throttles = CDP Emulation.setCPUThrottlingRate. 1 = 기준, 4 = 중급 안드로이드 근사. 밤까지 간 뒤에 건다(로딩이 4배 느려지지 않게).
// - 화면: ?mode=solo&debug=1&chaser=0 (대기 화면 → 낮 컷 → 밤). chaser=0 은 서 있는 5초 동안 잡히지 않게 하려는 것(교무부장님 그리기 비용은 안 들어간다).
//   window.__solo.room.place 로 대표 지점에 세우고(서버가 위치를 정한다, 걷기·충돌 없음) rAF 로 fps·1% low·50ms 초과 프레임을 잰다.
// - 드로콜·삼각형은 WebGL draw 호출을 별도 1.5초 동안 세어 프레임당 평균(그림자·후처리 패스 포함). fps 구간에는 훅을 걸지 않는다.
// - 로딩: ?mode=lobby 첫 화면과 solo 밤 진입까지 받은 바이트(CDP encodedDataLength). vite preview 는 압축하지 않으므로 gzip 추정치(파일별 zlib)도 함께.
// - 힙: 저품질·스로틀 1·서 있기 N초 동안 10초마다 performance.memory (시작·끝에 CDP GC 한 번씩).
// - 결과: tools/out/perf-profile/result.json + 표 출력. 5173·8787·8790·8796 은 건드리지 않는다. 띄운 preview 는 PID(트리)로만 끈다.
// - 주의: headless GPU 는 데스크톱 GPU 라 GPU 부담은 과소평가된다(CPU 스로틀은 JS·드로콜 제출 비용만 늘린다).
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { mkdirSync, writeFileSync, readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { chromium, type Browser, type CDPSession, type Page } from 'playwright';

const root = resolve(import.meta.dirname, '..');
function arg(name: string, def: string): string {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1]! : def;
}
const outDir = join(root, 'tools', 'out', 'perf-profile');
const distDir = join(outDir, 'dist');
const configs = arg('configs', 'low:1,high:1,low:2').split(',').map((s) => { const [q, d] = s.split(':'); return { tier: q as 'low' | 'high', dpr: Number(d ?? 1) }; });
const throttles = arg('throttles', '1,4').split(',').map(Number);
const SECS = Number(arg('seconds', '5'));
const HEAP_S = Number(arg('heap', '300'));
const onlySpots = arg('only', '').split(',').filter(Boolean);
const PORT = Number(arg('port', '5194'));
const W = 1280, H = 800;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
mkdirSync(outDir, { recursive: true });

// ---------- build + preview ----------
if (arg('no-build', '0') !== '1') {
  console.log('build: npm run build -w client (outDir = tools/out/perf-profile/dist, client/dist 는 건드리지 않음)');
  const r = spawnSync(`npm run build -w client -- --outDir "${distDir}" --emptyOutDir`, { cwd: root, shell: true, stdio: 'ignore' });
  if (r.status !== 0) { console.error('build 실패'); process.exit(1); }
}
if (!existsSync(join(distDir, 'index.html'))) { console.error('dist 없음'); process.exit(1); }

let preview: ChildProcess | null = null;
function stopPreview(): void {
  if (!preview || preview.pid === undefined) return;
  if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(preview.pid), '/T', '/F'], { stdio: 'ignore' });
  else { try { process.kill(-preview.pid, 'SIGTERM'); } catch { preview.kill('SIGTERM'); } }
  preview = null;
}
process.on('exit', stopPreview);
process.on('SIGINT', () => { stopPreview(); process.exit(130); });
process.on('SIGTERM', () => { stopPreview(); process.exit(143); });

async function startPreview(): Promise<string> {
  preview = spawn(`npx vite preview --outDir "${distDir}" --port ${PORT}`, [], { cwd: join(root, 'client'), shell: true, stdio: ['ignore', 'pipe', 'pipe'], detached: process.platform !== 'win32' });
  let buf = '';
  const onData = (d: Buffer) => { buf += d.toString(); };
  preview.stdout!.on('data', onData); preview.stderr!.on('data', onData);
  for (let i = 0; i < 100; i++) {
    const m = buf.replace(new RegExp(String.fromCharCode(27) + "\\[[0-9;]*m", "g"), '').match(/Local:\s+(http:\/\/localhost:(\d+)\/)/);
    if (m) {
      const port = Number(m[2]);
      if (port === 5173 || port === 8787 || port === 8790 || port === 8796) throw new Error(`금지 포트 ${port}`);
      return m[1]!;
    }
    await sleep(200);
  }
  throw new Error('vite preview 가 안 뜸: ' + buf.slice(0, 300));
}

// ---------- helpers ----------
const CHROME_ARGS = ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--hide-scrollbars', '--enable-precise-memory-info'];
interface Rect { x0: number; x1: number; z0: number; z1: number }
interface RoomInfo { id: string; type: string; rect: Rect; dy?: number }
interface FloorInfo { rooms: RoomInfo[]; stairs: Rect[] }

async function openGame(browser: Browser, base: string, tier: string, dpr: number): Promise<{ page: Page; cdp: CDPSession; errs: string[]; bytes: number; urls: Map<string, number> }> {
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: dpr });
  const page = await ctx.newPage();
  await page.addInitScript('window.__name = (f) => f;');
  const errs: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  page.on('pageerror', (e) => errs.push(`pageerror: ${e.message}`));
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Network.enable');
  const urls = new Map<string, number>(); const pending = new Map<string, string>();
  let bytes = 0;
  cdp.on('Network.requestWillBeSent', (e: { requestId: string; request: { url: string } }) => { pending.set(e.requestId, e.request.url); });
  cdp.on('Network.loadingFinished', (e: { requestId: string; encodedDataLength: number }) => {
    bytes += e.encodedDataLength; const u = pending.get(e.requestId); if (u) urls.set(u, (urls.get(u) ?? 0) + e.encodedDataLength);
  });
  await page.goto(`${base}?mode=solo&debug=1&chaser=0&q=${tier}`, { waitUntil: 'load' });
  await page.waitForFunction('window.__sehwa && window.__sehwa.night.active && window.__solo', undefined, { timeout: 180_000 });
  await sleep(1500);
  return { page, cdp, errs, get bytes() { return bytes; }, urls } as { page: Page; cdp: CDPSession; errs: string[]; bytes: number; urls: Map<string, number> };
}

const PLACE = `(f, x, z, yaw) => { const s = window.__solo; const q = s.room.players.values().next().value; s.room.place(q, { f, x, z, yaw }, 'spawn', performance.now()); }`;
async function place(page: Page, f: string, x: number, z: number, yaw: number): Promise<boolean> {
  await page.evaluate(`(${PLACE})(${JSON.stringify(f)}, ${x}, ${z}, ${yaw})`);
  try { await page.waitForFunction(`window.__sehwa.world.floorId === ${JSON.stringify(f)}`, undefined, { timeout: 15_000 }); } catch { return false; }
  await sleep(300);
  await page.evaluate(`(() => { const p = window.__sehwa.player; p.yaw = ${yaw}; p.pitch = 0; })()`);
  return true;
}
const yawTo = (sx: number, sz: number, tx: number, tz: number) => Math.atan2(-(tx - sx), -(tz - sz));

async function readFloor(page: Page): Promise<FloorInfo> {
  return await page.evaluate(`(() => { const f = window.__sehwa.player.floor; return { rooms: f.rooms.map(r => ({ id: r.id, type: r.type, rect: r.rect, dy: r.dy })), stairs: f.stairs }; })()`) as FloorInfo;
}

interface Spot { name: string; f: string; x: number; z: number; yaw: number }
const FLOOR_ORDER = ['B1', '1F', '2F', '3F', '4F', '5F', '6F'];

/** 한 번 돌아다니며 층별 방·계단을 읽고, 대표 지점 목록을 만든다. */
async function discoverSpots(page: Page): Promise<{ spots: Spot[]; notes: string[] }> {
  const info: Record<string, FloorInfo> = {};
  const notes: string[] = [];
  for (const f of FLOOR_ORDER) {
    const ok = await place(page, f, 65, 0.5, -Math.PI / 2);
    if (!ok) { notes.push(`${f}: 도착 실패`); continue; }
    await sleep(500);
    info[f] = await readFloor(page);
  }
  const spots: Spot[] = [];
  const mid = (r: Rect) => ({ x: (r.x0 + r.x1) / 2, z: (r.z0 + r.z1) / 2 });
  const corridor = (f: string, frac: number, tag = 'corridor') => {
    const rooms = info[f]?.rooms ?? []; if (!rooms.length) return;
    const x0 = Math.min(...rooms.map((r) => r.rect.x0)), x1 = Math.max(...rooms.map((r) => r.rect.x1));
    const x = x0 + (x1 - x0) * frac;
    spots.push({ name: `${f}-${tag}`, f, x, z: 0.5, yaw: -Math.PI / 2 });
  };
  const roomSpot = (f: string, pred: (r: RoomInfo) => boolean, tag: string) => {
    const r = info[f]?.rooms.find(pred); if (!r) { notes.push(`${f}-${tag}: 해당 방 없음`); return; }
    const sx = r.rect.x0 + 1, sz = r.rect.z0 + 1, tx = r.rect.x1 - 1, tz = r.rect.z1 - 1;
    spots.push({ name: `${f}-${tag}(${r.id})`, f, x: sx, z: sz, yaw: yawTo(sx, sz, tx, tz) });
  };
  const roomAnyFloor = (type: string, tag: string) => {
    for (const f of FLOOR_ORDER) { const r = info[f]?.rooms.find((q) => q.type === type); if (r) { roomSpot(f, (q) => q.id === r.id, tag); return; } }
    notes.push(`${tag}: ${type} 방 없음`);
  };
  const stairSpot = (f: string) => {
    const s = info[f]?.stairs[0]; if (!s) { notes.push(`${f}-stairs: 계단 없음`); return; }
    const c = mid(s), alongX = s.x1 - s.x0 >= s.z1 - s.z0;
    spots.push({ name: `${f}-stairs`, f, x: c.x, z: c.z, yaw: alongX ? -Math.PI / 2 : Math.PI });
  };
  const isClass = (r: RoomInfo) => r.type === 'classroom';
  const notCorridorish = (r: RoomInfo) => !['wc', 'elevator', 'locked', 'storage'].includes(r.type);
  corridor('B1', 0.3); roomSpot('B1', (r) => r.type === 'lab' || notCorridorish(r), 'room');
  corridor('1F', 0.3); roomAnyFloor('exit', 'entrance'); corridor('1F', 0.7, 'corridor2');
  corridor('2F', 0.5); roomSpot('2F', isClass, 'classroom');
  corridor('3F', 0.5); stairSpot('3F'); roomSpot('3F', isClass, 'classroom');
  corridor('4F', 0.5); roomSpot('4F', (r) => r.type === 'music', 'music');
  corridor('5F', 0.3); roomSpot('5F', isClass, 'classroom'); roomSpot('5F', (r) => r.type === 'wc', 'wc'); stairSpot('5F');
  corridor('6F', 0.5); roomSpot('6F', notCorridorish, 'room');
  roomAnyFloor('cafeteria', 'cafeteria'); roomAnyFloor('hall', 'hall');
  const filtered = onlySpots.length ? spots.filter((s) => onlySpots.some((o) => s.name.startsWith(o))) : spots;
  return { spots: filtered, notes };
}

const MEASURE = `(secs) => new Promise((res) => {
  const dts = []; let last = 0; const t0 = performance.now();
  const step = (t) => { if (last) dts.push(t - last); last = t; if (t - t0 < secs * 1000) requestAnimationFrame(step); else res(dts); };
  requestAnimationFrame(step);
})`;
const GLCOUNT = `(ms) => new Promise((res) => {
  const protos = [WebGL2RenderingContext.prototype, WebGLRenderingContext.prototype];
  const names = ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements'];
  let calls = 0, tris = 0; const orig = [];
  const tri = (mode, n) => (mode === 4 ? n / 3 : mode === 5 || mode === 6 ? Math.max(0, n - 2) : 0);
  for (const p of protos) for (const nm of names) {
    const o = p[nm]; if (!o) continue; orig.push([p, nm, o]);
    p[nm] = function (...a) {
      calls++;
      if (nm === 'drawElements' || nm === 'drawArrays') tris += tri(a[0], a[nm === 'drawArrays' ? 2 : 1]);
      else if (nm === 'drawElementsInstanced') tris += tri(a[0], a[1]) * a[4];
      else if (nm === 'drawArraysInstanced') tris += tri(a[0], a[2]) * a[3];
      else if (nm === 'drawRangeElements') tris += tri(a[0], a[3]);
      return o.apply(this, a);
    };
  }
  let frames = 0; const t0 = performance.now();
  const step = (t) => { frames++; if (t - t0 < ms) requestAnimationFrame(step); else { for (const [p, nm, o] of orig) p[nm] = o; res({ calls, tris, frames }); } };
  requestAnimationFrame(step);
})`;

interface SpotResult { spot: string; floor: string; fps: number; low1: number; p99ms: number; over50: number; frames: number; calls: number; tris: number }
function stats(dts: number[]) {
  const n = dts.length; const total = dts.reduce((a, b) => a + b, 0);
  const sorted = [...dts].sort((a, b) => b - a);
  const k = Math.max(1, Math.ceil(n * 0.01));
  const worst = sorted.slice(0, k); const worstAvg = worst.reduce((a, b) => a + b, 0) / worst.length;
  return { fps: n ? (n * 1000) / total : 0, low1: 1000 / worstAvg, p99ms: sorted[Math.max(0, Math.floor(n * 0.01) - 0)] ?? 0, over50: dts.filter((d) => d > 50).length, frames: n };
}

async function measureConfig(browser: Browser, base: string, cfg: { tier: 'low' | 'high'; dpr: number }, preSpots: Spot[] | null) {
  const { page, cdp, errs } = await openGame(browser, base, cfg.tier, cfg.dpr);
  const disc = preSpots ? { spots: preSpots, notes: [] as string[] } : await discoverSpots(page);
  const byThrottle: Record<string, SpotResult[]> = {};
  for (const rate of throttles) {
    await cdp.send('Emulation.setCPUThrottlingRate', { rate });
    const rows: SpotResult[] = [];
    for (const s of disc.spots) {
      if (!(await place(page, s.f, s.x, s.z, s.yaw))) { console.log(`  ${s.name}: 이동 실패`); continue; }
      await sleep(1500 * Math.min(rate, 2));
      const dts = (await page.evaluate(`(${MEASURE})(${SECS})`)) as number[];
      const gl = (await page.evaluate(`(${GLCOUNT})(1500)`)) as { calls: number; tris: number; frames: number };
      const st = stats(dts);
      const row: SpotResult = { spot: s.name, floor: s.f, fps: +st.fps.toFixed(1), low1: +st.low1.toFixed(1), p99ms: +st.p99ms.toFixed(1), over50: st.over50, frames: st.frames, calls: Math.round(gl.calls / Math.max(1, gl.frames)), tris: Math.round(gl.tris / Math.max(1, gl.frames)) };
      rows.push(row);
      console.log(`  [${cfg.tier} dpr${cfg.dpr} x${rate}] ${s.name.padEnd(26)} fps ${String(row.fps).padStart(5)}  1%low ${String(row.low1).padStart(5)}  >50ms ${String(row.over50).padStart(3)}  calls ${row.calls}  tris ${row.tris}`);
    }
    byThrottle[String(rate)] = rows;
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  }
  const spotsUsed = disc.spots;
  await page.context().close();
  return { byThrottle, spots: spotsUsed, notes: disc.notes, errors: errs.slice(0, 10) };
}

// ---------- load size ----------
function walk(dir: string, base = dir): { rel: string; size: number; gz: number }[] {
  const out: { rel: string; size: number; gz: number }[] = [];
  for (const n of readdirSync(dir)) {
    const p = join(dir, n); const st = statSync(p);
    if (st.isDirectory()) out.push(...walk(p, base));
    else { const buf = readFileSync(p); const compressible = /\.(js|css|html|json|svg|webmanifest|mjs|txt)$/.test(n); out.push({ rel: p.slice(base.length + 1).replace(/\\/g, '/'), size: st.size, gz: compressible ? gzipSync(buf).length : st.size }); }
  }
  return out;
}
function gzEstimate(urls: Map<string, number>, files: { rel: string; size: number; gz: number }[]): number {
  const m = new Map(files.map((f) => [f.rel, f.gz] as const)); let total = 0;
  for (const [u, raw] of urls) { const rel = new URL(u).pathname.replace(/^\//, ''); total += m.get(rel) ?? raw; }
  return total;
}

// ---------- main ----------
let exitCode = 0;
try {
  const base = await startPreview();
  console.log(`preview: ${base} (PID ${preview?.pid})`);
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: CHROME_ARGS });
  const result: Record<string, unknown> = { capturedAt: new Date().toISOString(), viewport: { w: W, h: H }, seconds: SECS, throttles, chaser: 'off', note: 'headless GPU is a desktop GPU: GPU load is underestimated; CPU throttle only slows JS/draw submission' };
  try {
    // load size
    const files = walk(distDir);
    const distRaw = files.reduce((a, f) => a + f.size, 0), distGz = files.reduce((a, f) => a + f.gz, 0);
    {
      const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
      const page = await ctx.newPage(); const cdp = await ctx.newCDPSession(page); await cdp.send('Network.enable');
      const urls = new Map<string, number>(); const pend = new Map<string, string>(); let bytes = 0;
      cdp.on('Network.requestWillBeSent', (e: { requestId: string; request: { url: string } }) => { pend.set(e.requestId, e.request.url); });
      cdp.on('Network.loadingFinished', (e: { requestId: string; encodedDataLength: number }) => { bytes += e.encodedDataLength; const u = pend.get(e.requestId); if (u) urls.set(u, (urls.get(u) ?? 0) + e.encodedDataLength); });
      await page.goto(`${base}?mode=lobby`, { waitUntil: 'networkidle' }); await sleep(1500);
      const lobbyRaw = bytes, lobbyGz = gzEstimate(urls, files);
      await ctx.close();
      const g = await openGame(browser, base, 'low', 1);
      const soloRaw = g.bytes, soloGz = gzEstimate(g.urls, files);
      await g.page.context().close();
      result.load = { distFiles: files.length, distRawBytes: distRaw, distGzipEstBytes: distGz, firstScreenLobbyRawBytes: lobbyRaw, firstScreenLobbyGzipEstBytes: lobbyGz, soloToNightRawBytes: soloRaw, soloToNightGzipEstBytes: soloGz, budgetBytes: 5 * 1024 * 1024 };
      console.log(`load: dist ${(distRaw / 1e6).toFixed(2)}MB (gzip est ${(distGz / 1e6).toFixed(2)}MB), lobby first screen ${(lobbyRaw / 1e6).toFixed(2)}MB (gz ${(lobbyGz / 1e6).toFixed(2)}MB), solo->night ${(soloRaw / 1e6).toFixed(2)}MB (gz ${(soloGz / 1e6).toFixed(2)}MB)`);
    }
    // fps
    const fps: Record<string, unknown> = {};
    let spots: Spot[] | null = null;
    for (const cfg of configs) {
      const key = `${cfg.tier}-dpr${cfg.dpr}`;
      console.log(`== ${key}`);
      const r = await measureConfig(browser, base, cfg, spots);
      spots = r.spots;
      fps[key] = r;
    }
    result.fps = fps;
    // heap
    if (HEAP_S > 0) {
      console.log(`== heap: low, 스로틀 1, 서 있기 ${HEAP_S}초 (10초 간격)`);
      const { page, cdp } = await openGame(browser, base, 'low', 1);
      await place(page, '5F', 30, 0.5, -Math.PI / 2);
      await cdp.send('HeapProfiler.enable'); await cdp.send('HeapProfiler.collectGarbage'); await sleep(500);
      const mem = () => page.evaluate('performance.memory.usedJSHeapSize') as Promise<number>;
      const series: { t: number; mb: number }[] = [];
      const start = await mem(); series.push({ t: 0, mb: +(start / 1048576).toFixed(1) });
      for (let t = 10; t <= HEAP_S; t += 10) { await sleep(10_000); series.push({ t, mb: +((await mem()) / 1048576).toFixed(1) }); }
      const endRaw = await mem(); await cdp.send('HeapProfiler.collectGarbage'); await sleep(500); const endGc = await mem();
      const peak = Math.max(...series.map((s) => s.mb));
      result.heap = { seconds: HEAP_S, startAfterGcMB: +(start / 1048576).toFixed(1), endRawMB: +(endRaw / 1048576).toFixed(1), endAfterGcMB: +(endGc / 1048576).toFixed(1), peakMB: peak, deltaAfterGcMB: +((endGc - start) / 1048576).toFixed(1), series };
      console.log(`heap: start(GC) ${(start / 1048576).toFixed(1)}MB -> end(GC) ${(endGc / 1048576).toFixed(1)}MB, peak ${peak}MB`);
      await page.context().close();
    }
  } finally { await browser.close(); }

  writeFileSync(join(outDir, 'result.json'), JSON.stringify(result, null, 2));
  // table
  const fpsAll = result.fps as Record<string, { byThrottle: Record<string, SpotResult[]> }>;
  for (const [key, v] of Object.entries(fpsAll)) {
    for (const [rate, rows] of Object.entries(v.byThrottle)) {
      const min = rows.reduce((a, b) => (b.fps < a.fps ? b : a), rows[0]!);
      const bad = rows.filter((r) => r.fps < 30 || r.low1 < 30);
      console.log(`\n### ${key} CPU x${rate}: 최저 ${min.spot} ${min.fps}fps / 30 미만(평균 fps) ${rows.filter((r) => r.fps < 30).length}곳 / 1%low 30 미만 ${rows.filter((r) => r.low1 < 30).length}곳`);
      console.log('spot | fps | 1%low | p99ms | >50ms | calls | tris');
      for (const r of rows) console.log(`${r.spot} | ${r.fps} | ${r.low1} | ${r.p99ms} | ${r.over50} | ${r.calls} | ${r.tris}${r.fps < 30 ? ' <-- FAIL' : ''}`);
      void bad;
    }
  }
  console.log(`\n저장: ${join(outDir, 'result.json')}`);
} catch (e) {
  console.error(e); exitCode = 1;
} finally {
  stopPreview();
}
process.exit(exitCode);
