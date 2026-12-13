/* eslint-disable @typescript-eslint/no-explicit-any -- capture script pokes debug globals on window */
// 아침 컷 빛 검수 (T5-2a, P-27 지시 2): ?mode=solo 실제 Room에서 판을 끝내고(room.end) 엔딩 종이를 건너뛰어 아침 컷만 바로 튼다.
//   npx tsx tools/morning-light-capture.ts [--out tools/out/morning-light] [--q high,low] [--buns 1] [--seat mid|A|B|C|D]
// 결과: {q}-arrive.png(교무부장님이 막 멈춤, 2.5초) · {q}-bow.png(합장, 3.3초) · stats.json(드로콜·삼각형) · 콘솔 오류.
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { chromium } from 'playwright';

const root = resolve(import.meta.dirname, '..');
const arg = (name: string, def: string) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1]! : def; };
const out = resolve(process.cwd(), arg('out', join(root, 'tools', 'out', 'morning-light')));
const tiers = arg('q', 'high,low').split(',');
const buns = arg('buns', '1') === '1';
const seat = arg('seat', 'mid');
const base = 'http://localhost:5173/';
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
let dev: ChildProcess | null = null;
const isUp = async () => { try { return (await fetch(base, { signal: AbortSignal.timeout(1500) })).ok; } catch { return false; } };
function stopDev() { if (dev?.pid !== undefined) { if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(dev.pid), '/T', '/F'], { stdio: 'ignore' }); else dev.kill('SIGTERM'); } dev = null; }
process.on('exit', stopDev);
if (!(await isUp())) { dev = spawn('npm run dev -w client', [], { cwd: root, stdio: 'ignore', shell: true }); for (let i = 0; i < 150 && !(await isUp()); i++) await sleep(200); }
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--hide-scrollbars'] });
const errors: string[] = [];
const stats: Record<string, unknown> = {};
try {
  for (const q of tiers) {
    const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 })).newPage();
    page.on('pageerror', e => errors.push(`${q}: ${String(e)}`));
    page.on('console', m => { if (m.type() === 'error') errors.push(`${q}: ${m.text()}`); });
    await page.goto(`${base}?mode=solo&debug=1&chaser=0&q=${q}&morningSeat=${seat}`);
    await page.waitForFunction(() => (window as any).__sehwa?.night?.active === true, null, { timeout: 90000 });
    await sleep(2500);
    await page.addStyleTag({ content: '.fin,.after-escape{display:none!important}' });
    await page.evaluate((b) => {
      const room = (window as any).__solo.room;
      room.end(Date.now());
      setTimeout(() => {   // finale.ts 의 morning 콜백과 같게: 자막 비우고 칠판을 아침(지운 자국)으로
        const s = (window as any).__sehwa;
        const cap = document.querySelector<HTMLElement>('.caption'); if (cap) cap.textContent = '';
        s.flow.boardMode('morning');
        s.morning.start(b, () => {});
      }, 600);
    }, buns);
    await page.waitForFunction(() => (window as any).__sehwa.morning.active === true, null, { timeout: 10000 });
    // ♪ 머리 위 상태 아이콘은 debug=1 전용 표시(학생 화면에는 없다) — 검수 캡처에서도 숨긴다(Neon H-36)
    await page.evaluate(() => { let o: any = (window as any).__sehwa.world.root; while (o.parent) o = o.parent; o.traverse((x: any) => { if (x.isSprite && x.renderOrder === 5) { x.material.visible = false; } }); });
    await sleep(2500);
    await page.screenshot({ path: join(out, `${q}-arrive.png`) });
    stats[q] = await page.evaluate(() => (window as any).__stats ?? null);
    await sleep(800);
    await page.screenshot({ path: join(out, `${q}-bow.png`) });
    await page.close();
  }
  writeFileSync(join(out, 'stats.json'), JSON.stringify({ stats, errors }, null, 2));
  console.log('done', JSON.stringify(stats), 'errors', JSON.stringify(errors));
} finally { await browser.close(); stopDev(); }
