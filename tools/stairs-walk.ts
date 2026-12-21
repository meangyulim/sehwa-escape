// 계단 걷기 시험(T3-1b). 3F → (내려가는 계단) 2.5층 층참 → 2F(올라가는 계단 줄로 내려감) → 층참 → 2.5층 급식실 → 층참 → 3F.
// 12/21: 서쪽 계단은 좌우가 뒤집혔다(upEast) — 내려가는 줄 = 서쪽 x≈15.5, 올라가는 줄 = 동쪽 x≈16.75
// 사용: npx tsx tools/stairs-walk.ts [--out <폴더>]   (dev 서버가 없으면 띄운다)
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { chromium } from 'playwright';

const root = resolve(import.meta.dirname, '..');
const args = process.argv.slice(2);
const oi = args.indexOf('--out');
const out = resolve(oi >= 0 ? args[oi + 1]! : join(root, 'tools', 'out', 'stairs'));
const base = 'http://localhost:5173/';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function isUp(url: string): Promise<boolean> { try { return (await fetch(url, { signal: AbortSignal.timeout(1500) })).ok; } catch { return false; } }
let dev: ChildProcess | null = null;
function stopDev(): void { if (dev?.pid !== undefined) { if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(dev.pid), '/T', '/F'], { stdio: 'ignore' }); dev = null; } }
process.on('exit', stopDev);
mkdirSync(out, { recursive: true });
if (!(await isUp(base))) { dev = spawn('npm run dev -w client', [], { cwd: root, stdio: 'ignore', shell: true }); for (let i = 0; i < 150 && !(await isUp(base)); i++) await sleep(200); }
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--hide-scrollbars'] });
const errs: string[] = [];
try {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 })).newPage();
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  page.on('pageerror', (er) => errs.push(er.message));
  await page.goto(`${base}?mode=proto&world=1&chaser=0&floor=3F&x=15.5&z=-0.8&yaw=0`, { waitUntil: 'load' });
  await page.waitForFunction('window.__player && window.__player.world', undefined, { timeout: 90_000 });
  await sleep(3500);
  await page.waitForFunction('window.__player && window.__player.world', undefined, { timeout: 90_000 });
  const state = () => page.evaluate(`(() => { const p = window.__player; return { f: p.pc.floorId, x: +p.pc.pos.x.toFixed(2), z: +p.pc.pos.z.toFixed(2), y: +p.pc.camY().toFixed(2) }; })()`) as Promise<{ f: string; x: number; z: number; y: number }>;
  // 목표(x,z)를 바라보며 걷는다. 도착(0.25m 안) 또는 시간 초과까지.
  const go = (x: number, z: number, ms = 12000) => page.evaluate(`new Promise((res) => {
    const p = window.__player, tx = ${x}, tz = ${z}, lim = ${ms}, t0 = performance.now();
    function tick() {
      const dx = tx - p.pc.pos.x, dz = tz - p.pc.pos.z, d = Math.hypot(dx, dz);
      if (d < 0.25) { p.input.kbY = 0; return res('ok'); }
      if (performance.now() - t0 > lim) { p.input.kbY = 0; return res('timeout d=' + d.toFixed(2)); }
      p.pc.yaw = Math.atan2(-dx, -dz); p.pc.pitch = -0.25; p.input.kbY = 1; setTimeout(tick, 30);
    }
    tick();
  })`) as Promise<string>;
  const log: string[] = [];
  const step = async (name: string, x: number, z: number) => {
    const r = await go(x, z); await sleep(300);
    const s = await state(); log.push(`${name}: ${r} ${JSON.stringify(s)}`);
    await page.screenshot({ path: join(out, `${name}.png`) });
  };
  log.push(`start ${JSON.stringify(await state())}`);
  await step('01-3F-down-flight', 15.5, -4.0);
  await step('02-landing-2.5', 15.5, -6.4);
  await step('03-up-flight-side-down', 16.75, -6.4);
  await step('04-2F-corridor', 16.75, -1.0);
  await step('05-back-up-landing', 16.75, -6.4);
  // 급식실 문은 닫혀 있다: 문을 보고 '조사'를 눌러 연다
  await page.evaluate(`(() => { const p = window.__player; p.pc.yaw = 0; p.pc.pitch = 0; })()`);
  await sleep(200);
  log.push(`prompt ${await page.evaluate('window.__player.pc.prompt && window.__player.pc.prompt.key')}`);
  await page.evaluate('window.__player.input.pressInteract()'); await sleep(1200);
  await step('06-cafeteria-2.5', 16.75, -10.0);   // 12/21: 이 줄은 -10.5 앞에 식탁이 있다
  await step('07-out-to-landing', 16.75, -6.4);
  await step('08-down-side-landing', 15.5, -6.4);
  await step('09-flight-up-to-3F', 15.5, -4.0);
  await step('10-3F-corridor', 15.5, -1.0);
  console.log(log.join('\n'));
  console.log('floor events:', JSON.stringify(await page.evaluate("window.__player.log.filter((l) => l.startsWith('floor'))")));
} finally { await browser.close(); stopDev(); }
console.log(`저장: ${out}, 콘솔 에러 ${errs.length}건`, errs.slice(0, 5));
