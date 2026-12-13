// 복도 창 전후 캡처 (T3-26). npx tsx tools/window-capture.ts --out tools/out/window-clear/before
// 3층·5층 × 낮·밤 × high·low × 시점 3개(복도 북쪽 창 정면 / 복도 창 동쪽 끝 / 교실 남쪽 창 왼쪽). dev 서버(5173)가 없으면 띄운다.
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { chromium } from 'playwright';

const root = resolve(import.meta.dirname, '..');
function arg(name: string, def: string): string {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1]! : def;
}
const out = resolve(process.cwd(), arg('out', join(root, 'tools', 'out', 'window-clear')));
const base = arg('url', 'http://localhost:5173/');
const floors = arg('floors', '3F,5F').split(',');
const tods = arg('tods', 'day,night').split(',');
const tiers = arg('tiers', 'high,low').split(',');
const SHOTS: Record<string, string> = {
  corrN: 'x=108&z=0.9&yaw=0&pitch=-0.04',        // 복도 북쪽 창 정면: 주차장 → 도로 → 아파트
  corrNE: 'x=112&z=0.9&yaw=-0.75&pitch=-0.04',    // 복도 북쪽 창 동쪽 끝: 여중 체육관
  classSE: 'x=122.5&z=4.5&yaw=-2.3&pitch=-0.04',   // 동쪽 끝 교실 남쪽 창 왼쪽: 세화여중
};
const only = arg('shots', Object.keys(SHOTS).join(',')).split(',');
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function isUp(url: string): Promise<boolean> { try { return (await fetch(url, { signal: AbortSignal.timeout(1500) })).ok; } catch { return false; } }
let dev: ChildProcess | null = null;
function stopDev(): void {
  if (!dev || dev.pid === undefined) return;
  if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(dev.pid), '/T', '/F'], { stdio: 'ignore' });
  else { try { process.kill(-dev.pid, 'SIGTERM'); } catch { dev.kill('SIGTERM'); } }
  dev = null;
}
process.on('exit', stopDev);
mkdirSync(out, { recursive: true });
if (!(await isUp(base))) {
  dev = spawn('npm run dev -w client', [], { cwd: root, stdio: 'ignore', shell: true, detached: process.platform !== 'win32' });
  for (let i = 0; i < 150 && !(await isUp(base)); i++) await sleep(200);
}
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--hide-scrollbars'] });
const stats: Record<string, unknown> = {};
let errCount = 0;
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  for (const fl of floors) for (const tod of tods) for (const tier of tiers) for (const s of only) {
    const page = await ctx.newPage();
    const errs: string[] = [];
    page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
    page.on('pageerror', (e) => errs.push(e.message));
    await page.goto(`${base}?mode=world&floor=${fl}&${SHOTS[s]}&tod=${tod}&q=${tier}&shot=1`, { waitUntil: 'load' });
    try { await page.waitForFunction('window.__ready === true', undefined, { timeout: 90_000 }); } catch { errs.push('timeout: __ready'); }
    await sleep(1800);
    const name = `${fl}-${s}-${tod}-${tier}`;
    await page.screenshot({ path: join(out, `${name}.png`), type: 'png' });
    const info = await page.evaluate(() => (window as unknown as { __stats?: object }).__stats ?? null);
    stats[name] = { ...(info as object), consoleErrors: errs };
    errCount += errs.length;
    console.log(name, JSON.stringify(info), errs.length ? errs : '');
    await page.close();
  }
} finally { await browser.close(); }
writeFileSync(join(out, 'stats.json'), JSON.stringify({ capturedAt: new Date().toISOString(), consoleErrorCount: errCount, shots: stats }, null, 2));
console.log(`saved ${out}, console errors ${errCount}`);
