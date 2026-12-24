/* eslint-disable @typescript-eslint/no-explicit-any -- the check reads the engine's debug handle (window.__sound) */
// Sound start check (T5-16, rewritten for T5-85 and T5-107). A student page has its sound on from the start; the browser holds it back until the first
// touch, whatever that touch is. The title tune is fetched and decoded before that, so it plays with the touch — on the login screen, in the
// waiting room, and after the tab was hidden. The sound button goes on -> effects only -> off -> on; the press that lets the sound out switches nothing.
//   npx tsx tools/t516-audio-check.ts [chrome|webkit|all] [base]   (dev server 5173 must be running)
import { chromium, webkit, type BrowserContext, type BrowserType, type Page } from 'playwright';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const which = process.argv[2] ?? 'all', BASE = process.argv[3] ?? 'http://localhost:5173/';
let failed = 0;
const ok = (name: string, cond: boolean, extra = '') => { console.log(cond ? 'PASS' : 'FAIL', name, extra); if (!cond) failed++; };
const snap = (p: Page) => p.evaluate(() => { const e = (window as any).__sound; return { state: e.ctx?.state ?? 'none', mode: e.mode, loops: [...e.running].map(([k, r]: any) => `${k}:${r.spec.name}`), files: [...e.buffers.keys()].filter((n: string) => n.startsWith('bgm')) }; });
/** touch something and wait until the title tune is running; ms from the touch */
async function touch(p: Page, sel: string): Promise<number> {
  await p.evaluate(() => { (window as any).__t = (window as any).__u = undefined; addEventListener('pointerdown', () => { (window as any).__t ??= performance.now(); }, { capture: true, once: true }); });
  await p.locator(sel).first().tap();
  await p.waitForFunction(() => { const e = (window as any).__sound; if (e.ctx?.state !== 'running' || e.running.get('music')?.spec.name !== 'bgm-title') return false; (window as any).__u ??= performance.now(); return true; }, null, { timeout: 8000, polling: 20 }).catch(() => undefined);
  return p.evaluate(() => Math.round(((window as any).__u ?? Infinity) - (window as any).__t));
}
const login = async (ctx: BrowserContext) => {
  const page = await ctx.newPage(); await page.goto(`${BASE}?mode=lobby`, { waitUntil: 'load' }); await page.waitForSelector('input[name=nickname]');
  await page.waitForFunction(() => (window as any).__sound.has('bgm-title'), null, { timeout: 15000 }).catch(() => undefined);
  return page;
};

async function run(label: string, type: BrowserType, opts: object) {
  let browser;
  try { browser = await type.launch(opts); } catch (e) { console.log('SKIP', label, String(e).split('\n')[0]); return; }
  const fresh = () => browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
  const ctx = await fresh();
  await ctx.addInitScript('window.__name = (f) => f;');
  // 1) login screen
  const page = await login(ctx);
  if (!(await page.evaluate(() => 'AudioContext' in window || 'webkitAudioContext' in window))) { console.log('SKIP', label, 'this browser build has no Web Audio (check on a real iPad)'); await browser.close(); return; }
  const before = await snap(page);
  ok(`${label}: on from the start, held back until a touch, the title tune already decoded`, before.loops.length === 0 && before.mode === 'on' && before.files.includes('bgm-title'), JSON.stringify(before));
  ok(`${label}: the button does not ask to be pressed`, await page.evaluate(() => !document.querySelector('.snd-btn')!.classList.contains('ask')));
  const ms = await touch(page, 'input[name=nickname]');
  ok(`${label}: a touch on the name field -> title tune within 0.6 s`, ms < 600, `${ms} ms`);
  // hidden then back
  const hide = (v: boolean) => page.evaluate((h) => { Object.defineProperty(document, 'hidden', { value: h, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }, v);
  await hide(true); await sleep(400);
  const hid = await snap(page);
  await hide(false); await sleep(1200);
  const back = await snap(page);
  ok(`${label}: tab hidden then back -> running again`, hid.state !== 'running' && back.state === 'running' && back.loops.includes('music:bgm-title'), `${hid.state} -> ${JSON.stringify(back)}`);
  // a context that says 'running' while its clock stands still (iOS after a call): the second touch starts it again
  const again = await page.evaluate(async () => {
    const e = (window as any).__sound, c = e.ctx; let n = 0; const real = c.suspend.bind(c); c.suspend = () => { n++; return real(); };
    Object.defineProperty(c, 'currentTime', { get: () => 5, configurable: true });
    const tap = () => dispatchEvent(new PointerEvent('pointerdown')); tap(); await new Promise((r) => setTimeout(r, 900)); tap(); await new Promise((r) => setTimeout(r, 300));
    delete c.currentTime; c.suspend = real; return { n, state: c.state };
  });
  ok(`${label}: a clock that stands still is started again`, again.n === 1 && again.state === 'running', JSON.stringify(again));
  // the button's round
  await page.locator('.snd-btn').tap(); await sleep(400);
  const fx = await snap(page);
  ok(`${label}: button -> effects only`, fx.mode === 'fx' && !fx.loops.some((l: string) => l.startsWith('music')), JSON.stringify(fx.loops));
  await page.locator('.snd-btn').tap(); await sleep(400);
  ok(`${label}: again -> off, and the button says how to turn it on`, (await snap(page)).mode === 'off' && await page.evaluate(() => document.querySelector('.snd-btn')!.classList.contains('ask')));
  await page.reload({ waitUntil: 'load' }); await page.waitForSelector('.snd-btn');
  ok(`${label}: a refresh keeps 'off' in this tab`, (await snap(page)).mode === 'off');
  await page.close();
  const other = await login(ctx);
  ok(`${label}: a new visit on the same device is on again`, (await snap(other)).mode === 'on');
  const ms3 = await touch(other, '.snd-btn');
  ok(`${label}: the first touch on the sound button itself only lets the sound out`, ms3 < 600 && (await snap(other)).mode === 'on', `${ms3} ms`);
  await other.close();

  // 2) solo goes straight to the waiting room (2.5 s): any touch there too
  const p2 = await ctx.newPage();
  await p2.goto(`${BASE}?mode=solo&chaser=0&debug=1`, { waitUntil: 'load' });
  await p2.waitForSelector('.wait2d', { timeout: 30000 });
  const ms2 = await touch(p2, '.wait2d header');
  ok(`${label}: waiting room, any touch -> title tune`, ms2 < 2500, `${ms2} ms (touched at once, the file may still be on its way)`);
  await browser.close();
}

if (which === 'chrome' || which === 'all') await run('chrome', chromium, { channel: 'chrome', headless: true });
if (which === 'webkit' || which === 'all') await run('webkit', webkit, { headless: true });
console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
