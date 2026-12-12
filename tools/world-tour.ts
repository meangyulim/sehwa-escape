// 월드 임의 시점 캡처 (Playwright). npx tsx tools/world-tour.ts --out <폴더> "이름:층:x:z:yaw:pitch[:y]" ...
// 예) 2F 급식실 안: "cafe:2F:15.6:-17:0:-0.05:1.8"   (yaw 0 = 북, π/2 = 서, -π/2 = 동, π = 남. y = 층 바닥 위 발 높이)
//     8번째 칸 = 덧붙일 쿼리(dev.ts): "seat:2F:87.6:5:1.57:-0.1:0:hold=8&eye=1.05" 
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { chromium } from 'playwright';

const root = resolve(import.meta.dirname, '..');
const args = process.argv.slice(2);
const oi = args.indexOf('--out');
const out = resolve(oi >= 0 ? args.splice(oi, 2)[1]! : join(root, 'tools', 'out', 'world-tour'));
const qi = args.indexOf('--q');
const tier = qi >= 0 ? args.splice(qi, 2)[1]! : 'high';
const base = 'http://localhost:5173/';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function isUp(url: string): Promise<boolean> { try { return (await fetch(url, { signal: AbortSignal.timeout(1500) })).ok; } catch { return false; } }
let dev: ChildProcess | null = null;
function stopDev(): void { if (dev?.pid !== undefined) { if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(dev.pid), '/T', '/F'], { stdio: 'ignore' }); dev = null; } }
process.on('exit', stopDev);
mkdirSync(out, { recursive: true });
if (!(await isUp(base))) { dev = spawn('npm run dev -w client', [], { cwd: root, stdio: 'ignore', shell: true }); for (let i = 0; i < 150 && !(await isUp(base)); i++) await sleep(200); }
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--hide-scrollbars'] });
let errs = 0;
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  for (const spec of args) {
    const [name, floor, x, z, yaw, pitch, y, extra] = spec.split(':');
    const page = await ctx.newPage();
    const e: string[] = [];
    page.on('console', (m) => { if (m.type() === 'error') e.push(m.text()); });
    page.on('pageerror', (er) => e.push(er.message));
    await page.goto(`${base}?mode=world&floor=${floor}&x=${x}&z=${z}&yaw=${yaw}&pitch=${pitch}&y=${y ?? 0}&q=${tier}&shot=1${extra ? `&${extra}` : ''}`, { waitUntil: 'load' });
    try { await page.waitForFunction('window.__ready === true', undefined, { timeout: 90_000 }); } catch { e.push('timeout'); }
    await sleep(1200);
    await page.screenshot({ path: join(out, `${name}.png`) });
    const st = await page.evaluate(() => (window as unknown as { __stats?: object }).__stats ?? null);
    console.log(name, JSON.stringify(st), e.length ? e : '');
    errs += e.length;
    await page.close();
  }
} finally { await browser.close(); stopDev(); }
console.log(`저장: ${out}, 콘솔 에러 ${errs}건`);
