// 월드(3층) 캡처 (Playwright). npx tsx tools/world-capture.ts [--out <폴더>] [--tiers high,low] [--views 1,2,3] [--floor 3F]
// - dev 서버(5173)가 없으면 띄우고 끝나면 끈다. 설치된 Chrome(channel: 'chrome')을 쓴다.
// - 시점은 client/src/world/dev.ts 의 VIEWS(?mode=world&view=N). 결과: <out>/world-view{N}-{tier}.png, <out>/world-stats.json
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { chromium, type ConsoleMessage } from 'playwright';

const root = resolve(import.meta.dirname, '..');
function arg(name: string, def: string): string {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1]! : def;
}
const out = resolve(process.cwd(), arg('out', join(root, 'tools', 'out', 'world')));
const base = arg('url', 'http://localhost:5173/');
const tiers = arg('tiers', 'high,low').split(',');
const views = arg('views', '1,2,3,4,5,6,7,8,9').split(',').map(Number);
const floor = arg('floor', '3F');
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
process.on('SIGINT', () => { stopDev(); process.exit(130); });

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
  for (const tier of tiers) for (const v of views) {
    const page = await ctx.newPage();
    const errs: string[] = [];
    page.on('console', (m: ConsoleMessage) => { if (m.type() === 'error') errs.push(`console: ${m.text()}`); });
    page.on('pageerror', (e) => errs.push(`pageerror: ${e.message}`));
    await page.goto(`${base}?mode=world&floor=${floor}&view=${v}&q=${tier}&shot=1`, { waitUntil: 'load' });
    try { await page.waitForFunction('window.__ready === true', undefined, { timeout: 90_000 }); } catch { errs.push('timeout: __ready'); }
    await sleep(1500);
    const name = `world-view${v}-${tier}`;
    await page.screenshot({ path: join(out, `${name}.png`), type: 'png' });
    const info = await page.evaluate(() => (window as unknown as { __stats?: object }).__stats ?? null);
    stats[name] = { ...(info as object), consoleErrors: errs };
    errCount += errs.length;
    console.log(name, JSON.stringify(info), errs.length ? errs : '');
    await page.close();
  }
} finally { await browser.close(); }
writeFileSync(join(out, 'world-stats.json'), JSON.stringify({ capturedAt: new Date().toISOString(), consoleErrorCount: errCount, shots: stats }, null, 2));
console.log(`저장: ${out}, 콘솔 에러 ${errCount}건`);
stopDev();
