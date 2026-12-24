// Practice check (T5-109; --pc also T5-113, the mouse stays free): a student who never held a 3D game gets a finger picture on each side, and it goes away only after really walking and really looking around.
//   npx tsx tools/coach-check.ts [--size 844x390] [--out DIR] [--pc] [--base URL]   (dev server 5173 must be running)
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, type CDPSession, type Page } from 'playwright';

const arg = (n: string, d: string) => { const i = process.argv.indexOf(`--${n}`); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1]! : d; };
const [W, H] = arg('size', '844x390').split('x').map(Number) as [number, number], pc = process.argv.includes('--pc');
const out = arg('out', 'tools/out/coach'); mkdirSync(out, { recursive: true });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let failed = 0;
const ok = (name: string, cond: boolean, extra = '') => { console.log(cond ? 'PASS' : 'FAIL', name, extra); if (!cond) failed++; };
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11'] });
const errs: string[] = [];
async function night(intro = false): Promise<{ p: Page; cdp: CDPSession }> {
  const ctx = await b.newContext({ viewport: { width: W, height: H }, hasTouch: !pc, isMobile: !pc }); await ctx.addInitScript('window.__name = (f) => f;');
  const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 140)); });
  await p.goto(`${arg('base', 'http://localhost:5173/')}?mode=solo${intro ? '' : '&intro=0'}&debug=1&chaser=0&q=low`);
  await p.waitForFunction(intro ? `document.querySelector('canvas') && !document.querySelector('.wait2d')` : 'window.__sehwa && window.__sehwa.night.active', undefined, { timeout: 90000 });
  return { p, cdp: await ctx.newCDPSession(p) };
}
interface Seen { on: boolean; both: boolean; walk: string; look: string; hint: string; done: string }
const see = (p: Page) => p.evaluate(`(() => { const c = document.querySelector('.coach'), t = (s) => c?.querySelector('.co-' + s + ' .co-tag')?.innerText.trim() ?? ''; return { on: !!c && c.classList.contains('on'), both: !!c && c.classList.contains('both'), walk: t('walk'), look: t('look'), done: [...(c?.querySelectorAll('.co-side.done') ?? [])].map((e) => e.className.match(/co-(walk|look)/)[1]).join(','), hint: document.querySelector('.lobby .hint').textContent }; })()`) as Promise<Seen>;
type Pt = { x: number; y: number; id: number };
const touch = (cdp: CDPSession, type: 'touchStart' | 'touchMove' | 'touchEnd', pts: Pt[]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
const L = { x: Math.round(W * .2), y: Math.round(H * .74) }, R = { x: Math.round(W * .6), y: Math.round(H * .45) };
/** hold the left thumb up and / or swipe with the right one for `sec` */
async function play(cdp: CDPSession, sec: number, walk: boolean, look: boolean) {
  const a = (x: number, y: number): Pt => ({ x, y, id: 1 }), c = (x: number, y: number): Pt => ({ x, y, id: 2 });
  await touch(cdp, 'touchStart', [...(walk ? [a(L.x, L.y)] : []), ...(look ? [c(R.x, R.y)] : [])]);
  for (let i = 0; i < sec * 20; i++) { await touch(cdp, 'touchMove', [...(walk ? [a(L.x, L.y - 50)] : []), ...(look ? [c(R.x + Math.round(Math.sin(i / 7) * Math.max(100, W * .12)), R.y)] : [])]); await sleep(50); }
  await touch(cdp, 'touchEnd', []);
}

const { p, cdp } = await night();
ok('nothing during the black opening', !(await see(p)).on);
await p.waitForFunction(`document.querySelector('.coach')?.classList.contains('on')`, undefined, { timeout: 20000 }); await sleep(1200);
let s = await see(p); ok('both sides show when the night opens', s.on && !!s.walk && !!s.look, `${s.walk} | ${s.look} | hint "${s.hint}"`); await p.screenshot({ path: join(out, `${W}-1-both-sides.png`) });
if (pc) {
  await p.keyboard.down('KeyW'); await sleep(1800); await p.keyboard.up('KeyW'); await sleep(600); s = await see(p); ok('keys: walking is ticked, looking stays', s.done === 'walk', s.done);
  await p.mouse.move(W / 2, H / 2); await p.mouse.down(); for (let i = 0; i < 40; i++) { await p.mouse.move(W / 2 + Math.sin(i / 5) * 260, H / 2); await sleep(30); } await p.mouse.up(); await sleep(400); s = await see(p); ok('mouse: looking is ticked too, and the next hint is there', s.hint.includes('사물함'), JSON.stringify(s));
  // clicking the picture during the day cut used to capture the mouse: at night no button could be pressed (T5-113)
  const { p: q } = await night(true), locked = () => q.evaluate('!!document.pointerLockElement'); await sleep(3000); await q.mouse.click(W / 2, H / 2); await sleep(700); ok('a click during the day cut leaves the mouse free', !(await locked()));
  await q.waitForSelector('.lobby.night:not(.dismissed) .memo-band', { timeout: 60000 }); await sleep(1200); await q.locator('.memo-band').click({ timeout: 4000 }).catch(() => undefined); await sleep(700); ok('and the buttons work at night', !(await locked()) && await q.locator('.note-sheet.open').count() === 1);
} else {
  // taps only: told to keep the finger down
  for (let i = 0; i < 2; i++) { await touch(cdp, 'touchStart', [{ ...R, id: 3 }]); await sleep(60); await touch(cdp, 'touchEnd', []); await sleep(250); }
  s = await see(p); ok('only tapping: told not to let go', s.look !== '' && s.look.includes('떼지'), s.look); await p.screenshot({ path: join(out, `${W}-2-hold.png`) });
  await play(cdp, .6, true, false); await p.screenshot({ path: join(out, `${W}-3-walking.png`) });
  await play(cdp, 1.6, true, false); await sleep(900); s = await see(p); ok('walking is ticked, looking stays', s.done === 'walk' && s.on, JSON.stringify(s)); await p.screenshot({ path: join(out, `${W}-4-walked.png`) });
  await sleep(9000); s = await see(p); ok('it does not go away by itself', s.on && s.done === 'walk');
  await play(cdp, 2, false, true); await sleep(900); s = await see(p); ok('then both thumbs together', s.both && s.hint.includes('두 엄지'), JSON.stringify(s)); await p.screenshot({ path: join(out, `${W}-5-together.png`) });
  await play(cdp, 1.6, true, true); await sleep(1300); s = await see(p); ok('done: the pictures are gone and the next hint is there', !s.on && s.hint.includes('사물함'), `hint "${s.hint}"`); await p.screenshot({ path: join(out, `${W}-6-done.png`) });
  // someone who knows how: over in a few seconds
  const q = await night(); await q.p.waitForFunction(`document.querySelector('.coach')?.classList.contains('on')`, undefined, { timeout: 20000 }); const t0 = Date.now();
  await play(q.cdp, 3, true, true); await sleep(200); ok('a student who knows how is through in three seconds', !(await see(q.p)).on, `${Date.now() - t0} ms`);
}
await b.close();
console.log(failed ? `${failed} FAILED` : 'ALL PASS', '| page errors', errs.length, errs.slice(0, 3));
process.exit(failed ? 1 : 0);
