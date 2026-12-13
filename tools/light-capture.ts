// 전등 켬/끔 비교 캡처 (T3-63). npx tsx tools/light-capture.ts [--out <폴더>] [--tiers high,low] [--shots class,corr,...]
// 같은 시점에서 끔 → 켬(world.setObjectState) 순서로 찍는다. 공용 dev 서버(5173)를 쓴다(없으면 실패).
// 결과: <out>/{shot}-{tier}-off.png · -on.png, <out>/light-stats.json
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { chromium, type ConsoleMessage } from 'playwright';

const root = resolve(import.meta.dirname, '..');
function arg(name: string, def: string): string {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1]! : def;
}
const out = resolve(process.cwd(), arg('out', join(root, 'tools', 'out', 'lights')));
const base = arg('url', 'http://localhost:5173/');
const tiers = arg('tiers', 'high,low').split(',');
interface Shot { floor: string; x: number; z: number; yaw: number; pitch: number; ids: string[]; open?: string[] }
const SHOTS: Record<string, Shot> = {
  class: { floor: '3F', x: 36.6, z: 7.6, yaw: Math.PI / 2 + 0.35, pitch: -0.1, ids: ['2-3-light'] },                     // 교실 뒤 구석 → 칠판·책상
  corr: { floor: '3F', x: 22.5, z: -0.6, yaw: -Math.PI / 2 - 0.42, pitch: -0.04, ids: ['2-2-light'] },                   // 복도 → 2-2 문 유리·창
  corrFar: { floor: '3F', x: 18.5, z: -0.5, yaw: -Math.PI / 2 - 0.1, pitch: -0.03, ids: ['2-3-light', '2-5-light'] },   // 복도 멀리서 켠 교실 둘(10~18m · 29~37m)
  office: { floor: '2F', x: 31.6, z: 8.2, yaw: Math.PI / 2 + 0.3, pitch: -0.1, ids: ['2f-g2-office-light'] },              // 2학년부 교무실
  wc: { floor: '3F', x: 26.3, z: -3.15, yaw: 0.3, pitch: -0.06, ids: ['3f-wc2-light'] },
  classMid: { floor: '3F', x: 33.6, z: 5.6, yaw: Math.PI / 2 + 0.15, pitch: -0.42, ids: ['2-3-light'] },               // 켠 교실 가운데: 책상·바닥이 고르게 밝은지
  corrFlash: { floor: '3F', x: 6.5, z: 0.1, yaw: -Math.PI / 2, pitch: -0.18, ids: ['2-1-light'] },                      // 복도 손전등 정면(화면 가운데 빛무리)                                // 화장실
};
const pick = arg('shots', Object.keys(SHOTS).join(',')).split(',');
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--hide-scrollbars'] });
const stats: Record<string, unknown> = {};
let errCount = 0;
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  for (const tier of tiers) for (const name of pick) {
    const s = SHOTS[name];
    if (!s) continue;
    const page = await ctx.newPage();
    const errs: string[] = [];
    page.on('console', (m: ConsoleMessage) => { if (m.type() === 'error') errs.push(`console: ${m.text()}`); });
    page.on('pageerror', (e) => errs.push(`pageerror: ${e.message}`));
    const open = s.open?.length ? `&open=${s.open.join(',')}` : '';
    await page.goto(`${base}?mode=world&floor=${s.floor}&x=${s.x}&z=${s.z}&yaw=${s.yaw}&pitch=${s.pitch}&q=${tier}&shot=1${open}`, { waitUntil: 'load' });
    try { await page.waitForFunction('window.__ready === true', undefined, { timeout: 90_000 }); } catch { errs.push('timeout: __ready'); }
    await sleep(1800);
    const read = () => page.evaluate(() => (window as unknown as { __stats?: object }).__stats ?? null);
    await page.screenshot({ path: join(out, `${name}-${tier}-off.png`) });
    const off = await read();
    await page.evaluate((ids) => { const w = (window as unknown as { __dbg: { world: { setObjectState(id: string, st: string): void } } }).__dbg.world; for (const id of ids) w.setObjectState(id, 'on'); }, s.ids);
    await sleep(1200);
    await page.screenshot({ path: join(out, `${name}-${tier}-on.png`) });
    const on = await read();
    stats[`${name}-${tier}`] = { off, on, consoleErrors: errs };
    errCount += errs.length;
    console.log(name, tier, JSON.stringify({ off, on }), errs.length ? errs : '');
    await page.close();
  }
} finally { await browser.close(); }
writeFileSync(join(out, 'light-stats.json'), JSON.stringify({ capturedAt: new Date().toISOString(), consoleErrorCount: errCount, shots: stats }, null, 2));
console.log(`저장: ${out}, 콘솔 에러 ${errCount}건`);
