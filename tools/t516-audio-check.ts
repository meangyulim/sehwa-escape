/* eslint-disable @typescript-eslint/no-explicit-any -- the check reads the engine's debug handle (window.__sound) */
// T5-16: sound unlock check. Entry screen first tap -> AudioContext running + wait music; solo (auto-join, no entry) first drag; tab hidden / back.
//   npx tsx tools/t516-audio-check.ts [chrome|webkit|all]   (dev server 5173 must be running)
import { chromium, webkit, type BrowserType, type Page } from 'playwright';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const which = process.argv[2] ?? 'all';
let failed = 0;
const ok = (name: string, cond: boolean, extra = '') => { console.log(cond ? 'PASS' : 'FAIL', name, extra); if (!cond) failed++; };
const snap = (p: Page) => p.evaluate(() => { const e = (window as any).__sound; return { state: e.ctx?.state ?? 'none', loops: [...e.running.keys()], wanted: [...e.wanted.keys()] }; });

async function run(label: string, type: BrowserType, opts: object) {
  let browser;
  try { browser = await type.launch(opts); } catch (e) { console.log('SKIP', label, String(e).split('\n')[0]); return; }
  const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: label !== 'webkit-desktop' });
  // 1) login screen: nothing before the first touch, music right after it
  const page = await ctx.newPage();
  await page.goto('http://localhost:5173/?mode=lobby', { waitUntil: 'load' });
  await page.waitForSelector('input[name=nickname]');
  await sleep(500);
  const before = await snap(page);
  ok(`${label}: quiet before first input`, before.state === 'none' || before.loops.length === 0, JSON.stringify(before));
  await page.locator('input[name=nickname]').tap();
  await sleep(2500);
  const after = await snap(page);
  ok(`${label}: login first tap -> running + wait music`, after.state === 'running' && after.loops.includes('music'), JSON.stringify(after));
  // hidden then back
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  await sleep(400);
  const hid = await snap(page);
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { value: false, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  await sleep(1200);
  const back = await snap(page);
  ok(`${label}: tab hidden then back -> running again`, hid.state !== 'running' && back.state === 'running' && back.loops.includes('music'), `${hid.state} -> ${JSON.stringify(back)}`);
  // muted device: no music
  await page.evaluate(() => { (window as any).__sound.setMode('off'); });
  await sleep(500);
  ok(`${label}: muted -> no loop`, (await snap(page)).loops.length === 0);
  await page.close();

  // 2) auto-join (solo, no login screen): the first input is a joystick drag on the left half
  const p2 = await ctx.newPage();
  await p2.evaluate(() => localStorage.removeItem('sehwa-sound')).catch(() => {});
  await p2.goto('http://localhost:5173/?mode=solo&chaser=0&debug=1', { waitUntil: 'load' });
  await p2.waitForSelector('.wait2d', { timeout: 30000 });
  await p2.evaluate(() => { (window as any).__sound.setMode('on'); });
  const idle = await snap(p2);
  ok(`${label}: auto-join, no input yet -> context not running`, idle.state !== 'running', JSON.stringify(idle));
  await p2.touchscreen.tap(200, 200);     // the solo host starts the class after 2.5 s (SOLO_LOBBY_MS): look before that
  await sleep(1200);
  const first = await snap(p2);
  ok(`${label}: auto-join first touch -> running + wait music`, first.state === 'running' && first.loops.includes('music'), JSON.stringify(first));
  await browser.close();
}

if (which === 'chrome' || which === 'all') await run('chrome', chromium, { channel: 'chrome', headless: true });
if (which === 'webkit' || which === 'all') await run('webkit', webkit, { headless: true });
console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
