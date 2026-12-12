// 기준 장면 캡처 (Playwright). 명령 한 번으로 고품질·저품질 각 5개 고정 시점을 1280x800으로 찍는다.
//   npx tsx tools/lookdev-capture.ts [--out <폴더>] [--url <주소>] [--tiers high,low] [--views 1,2,3,4,5,6] [--chaser 0] [--tod day|morning] [--dusk 0.5]
// - --tod: 시간대 프리셋(T1-0j). --dusk: 낮→밤 전환의 한 순간(0~1)에 멈춰 찍는다. 파일 이름은 같고 폴더로 나눈다(예: --out tools/out/lookdev-day)
// - dev 서버(5173)가 없으면 스스로 띄우고 끝나면 끈다. 이미 떠 있으면 건드리지 않는다.
// - 설치된 Chrome(channel: 'chrome')을 쓴다. 브라우저를 따로 내려받지 않는다.
// - 시점은 페이지의 ?view=N 고정 시점(client/src/art/lookdev/lookdev.ts VIEWS)을 쓴다.
// - 결과: <out>/view{N}-{tier}.png, <out>/stats.json (fps·드로콜·삼각형·카메라 값·콘솔 에러)
// - 교무부장님 검수(T1-0i): 고품질로 view 7 → chaser-close-high.png(1.5m 정면), view 8 → chaser-10m-high.png(10m 복도). --chaser 0 이면 생략
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { chromium, type ConsoleMessage } from 'playwright';

const root = resolve(import.meta.dirname, '..');

function arg(name: string, def: string): string {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1]! : def;
}
const out = resolve(process.cwd(), arg('out', join(root, 'tools', 'out', 'lookdev')));
const base = arg('url', 'http://localhost:5173/');
const tiers = arg('tiers', 'high,low').split(',');
const views = arg('views', '1,2,3,4,5,6').split(',').map(Number);
const chaserShots = arg('chaser', '1') !== '0';
const tod = arg('tod', '');
const dusk = arg('dusk', '');
const todQ = (tod ? `&tod=${tod}` : '') + (dusk ? `&dusk=${dusk}` : '');
const W = 1280, H = 800;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function isUp(url: string): Promise<boolean> {
  try { return (await fetch(url, { signal: AbortSignal.timeout(1500) })).ok; } catch { return false; }
}

let dev: ChildProcess | null = null;
function stopDev(): void {
  if (!dev || dev.pid === undefined) return;
  if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(dev.pid), '/T', '/F'], { stdio: 'ignore' });
  else { try { process.kill(-dev.pid, 'SIGTERM'); } catch { dev.kill('SIGTERM'); } }
  dev = null;
}
process.on('exit', stopDev);
process.on('SIGINT', () => { stopDev(); process.exit(130); });
process.on('SIGTERM', () => { stopDev(); process.exit(143); });

async function ensureServer(): Promise<void> {
  if (await isUp(base)) { console.log('dev 서버가 이미 실행 중: 그대로 사용(끝나도 끄지 않음)'); return; }
  console.log('dev 서버 시작: npm run dev -w client');
  dev = spawn('npm run dev -w client', [], { cwd: root, stdio: 'ignore', shell: true, detached: process.platform !== 'win32' });
  for (let i = 0; i < 150; i++) { if (await isUp(base)) return; await sleep(200); }
  throw new Error(`dev 서버가 30초 안에 뜨지 않음: ${base}`);
}

interface ShotStats {
  view: number; tier: string; file: string;
  fps: number; calls: number; tris: number;
  camera: { x: number; y: number; z: number; rx: number; ry: number; rz: number };
  consoleErrors: string[];
}

let exitCode = 0;
try {
  mkdirSync(out, { recursive: true });
  await ensureServer();

  const browser = await chromium.launch({
    channel: 'chrome', headless: true,
    args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--hide-scrollbars'],
  });
  const stats: Record<string, ShotStats> = {};
  const allErrors: string[] = [];
  try {
    const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
    const jobs: { v: number; tier: string; name: string }[] = [];
    for (const tier of tiers) for (const v of views) jobs.push({ v, tier, name: `view${v}-${tier}` });
    if (chaserShots) jobs.push({ v: 7, tier: 'high', name: 'chaser-close-high' }, { v: 8, tier: 'high', name: 'chaser-10m-high' });
    for (const { v, tier, name } of jobs) {
      const page = await ctx.newPage();
      const errs: string[] = [];
      page.on('console', (m: ConsoleMessage) => { if (m.type() === 'error') errs.push(`console: ${m.text()}`); });
      page.on('pageerror', (e) => errs.push(`pageerror: ${e.message}`));
      page.on('response', (r) => { if (r.status() >= 400) errs.push(`http ${r.status()}: ${r.url()}`); });
      page.on('requestfailed', (r) => errs.push(`requestfailed: ${r.url()} ${r.failure()?.errorText ?? ''}`));

      const url = `${base}?view=${v}&q=${tier}&shot=1${todQ}`;
      await page.goto(url, { waitUntil: 'load' });
      try { await page.waitForFunction('window.__ready === true', undefined, { timeout: 60_000 }); }
      catch { errs.push(`timeout: __ready 안 켜짐 ${url}`); }
      await sleep(1500);

      const file = join(out, `${name}.png`);
      await page.screenshot({ path: file, type: 'png' });
      const info = await page.evaluate(() => {
        const w = window as unknown as {
          __stats?: { fps: number; calls: number; tris: number };
          __dbg?: { camera: { position: { x: number; y: number; z: number }; rotation: { x: number; y: number; z: number } } };
        };
        const c = w.__dbg?.camera;
        return {
          fps: w.__stats?.fps ?? -1, calls: w.__stats?.calls ?? -1, tris: w.__stats?.tris ?? -1,
          camera: c ? { x: c.position.x, y: c.position.y, z: c.position.z, rx: c.rotation.x, ry: c.rotation.y, rz: c.rotation.z } : null,
        };
      });
      const key = name;
      stats[key] = {
        view: v, tier, file: `${name}.png`,
        fps: info.fps, calls: info.calls, tris: info.tris,
        camera: info.camera ?? { x: NaN, y: NaN, z: NaN, rx: NaN, ry: NaN, rz: NaN },
        consoleErrors: errs,
      };
      for (const e of errs) allErrors.push(`${key} ${e}`);
      console.log(`${key} fps=${info.fps.toFixed(1)} calls=${info.calls} tris=${info.tris} errors=${errs.length}`);
      await page.close();
    }
  } finally {
    await browser.close();
  }

  writeFileSync(join(out, 'stats.json'), JSON.stringify({
    capturedAt: new Date().toISOString(), size: { width: W, height: H }, url: base,
    consoleErrorCount: allErrors.length, shots: stats,
  }, null, 2));
  console.log(`저장: ${out} (${Object.keys(stats).length}장 + stats.json), 콘솔 에러 ${allErrors.length}건`);
  if (allErrors.length) { for (const e of allErrors.slice(0, 10)) console.error(e); }
} catch (e) {
  console.error(e);
  exitCode = 1;
} finally {
  stopDev();
}
process.exit(exitCode);
