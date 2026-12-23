/* eslint-disable @typescript-eslint/no-explicit-any -- the check reads the engine's debug handle (window.__sound) */
// Sound start check (T5-16, rewritten for T5-85). The page is silent until its sound button is pressed (T5-70); the title tune is fetched and
// decoded before that, so it plays the moment the button is pressed — on the login screen, in the waiting room, and after the tab was hidden.
//   npx tsx tools/t516-audio-check.ts [chrome|webkit|all]   (dev server 5173 must be running)
import { chromium, webkit, type BrowserType, type Page } from 'playwright';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const which = process.argv[2] ?? 'all';
let failed = 0;
const ok = (name: string, cond: boolean, extra = '') => { console.log(cond ? 'PASS' : 'FAIL', name, extra); if (!cond) failed++; };
const snap = (p: Page) => p.evaluate(() => { const e = (window as any).__sound; return { state: e.ctx?.state ?? 'none', mode: e.mode, loops: [...e.running].map(([k, r]: any) => `${k}:${r.spec.name}`), files: [...e.buffers.keys()].filter((n: string) => n.startsWith('bgm')) }; });
/** press the button and wait until the title tune is running; ms from the press */
async function press(p: Page): Promise<number> {
  await p.evaluate(() => { addEventListener('pointerdown', () => { (window as any).__t ??= performance.now(); }, { capture: true }); });
  await p.locator('.snd-btn').tap();
  await p.waitForFunction(() => { const e = (window as any).__sound; if (e.ctx?.state !== 'running' || e.running.get('music')?.spec.name !== 'bgm-title') return false; (window as any).__u ??= performance.now(); return true; }, null, { timeout: 8000, polling: 20 }).catch(() => undefined);
  return p.evaluate(() => Math.round(((window as any).__u ?? Infinity) - (window as any).__t));
}

async function run(label: string, type: BrowserType, opts: object) {
  let browser;
  try { browser = await type.launch(opts); } catch (e) { console.log('SKIP', label, String(e).split('\n')[0]); return; }
  const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: label !== 'webkit-desktop' });
  // 1) login screen
  const page = await ctx.newPage();
  await page.goto('http://localhost:5173/?mode=lobby', { waitUntil: 'load' });
  await page.waitForSelector('input[name=nickname]');
  if (!(await page.evaluate(() => 'AudioContext' in window || 'webkitAudioContext' in window))) { console.log('SKIP', label, 'this browser build has no Web Audio (check on a real iPad)'); await browser.close(); return; }
  await page.waitForFunction(() => (window as any).__sound.has('bgm-title'), null, { timeout: 15000 }).catch(() => undefined);
  const before = await snap(page);
  ok(`${label}: login screen is silent, the title tune is already decoded`, before.loops.length === 0 && before.mode === 'off' && before.files.includes('bgm-title'), JSON.stringify(before));
  await page.locator('input[name=nickname]').tap();
  await sleep(400);
  ok(`${label}: another tap does not turn it on`, (await snap(page)).loops.length === 0);
  const ms = await press(page);
  ok(`${label}: button -> title tune within 0.6 s`, ms < 600, `${ms} ms`);
  // hidden then back
  const hide = (v: boolean) => page.evaluate((h) => { Object.defineProperty(document, 'hidden', { value: h, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }, v);
  await hide(true); await sleep(400);
  const hid = await snap(page);
  await hide(false); await sleep(1200);
  const back = await snap(page);
  ok(`${label}: tab hidden then back -> running again`, hid.state !== 'running' && back.state === 'running' && back.loops.includes('music:bgm-title'), `${hid.state} -> ${JSON.stringify(back)}`);
  // the button's round: on -> effects only -> off
  await page.locator('.snd-btn').tap(); await sleep(400);
  const fx = await snap(page);
  ok(`${label}: second press -> effects only`, fx.mode === 'fx' && fx.loops.length === 0, JSON.stringify(fx.loops));
  await page.locator('.snd-btn').tap(); await sleep(400);
  ok(`${label}: third press -> off`, (await snap(page)).mode === 'off');
  await page.close();

  // 2) solo goes straight to the waiting room (2.5 s): the button works there too
  const p2 = await ctx.newPage();
  await p2.goto('http://localhost:5173/?mode=solo&chaser=0&debug=1', { waitUntil: 'load' });
  await p2.waitForSelector('.wait2d', { timeout: 30000 });
  const ms2 = await press(p2);
  ok(`${label}: waiting room, button -> title tune`, ms2 < 2500, `${ms2} ms (pressed at once, the file may still be on its way)`);
  await browser.close();
}

if (which === 'chrome' || which === 'all') await run('chrome', chromium, { channel: 'chrome', headless: true });
if (which === 'webkit' || which === 'all') await run('webkit', webkit, { headless: true });
console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
