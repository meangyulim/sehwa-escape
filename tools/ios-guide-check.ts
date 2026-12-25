// iPhone full-screen guide check (T5-99, T5-108): the card is the first thing an iPhone sees, whichever way it is held, and never gets in the way elsewhere.
//   npx tsx tools/ios-guide-check.ts [base] [out folder]   (dev server 5173 must be running)
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, webkit, type Page } from 'playwright';

const BASE = process.argv[2] ?? 'http://localhost:5173/', out = process.argv[3] ?? 'tools/out/ios-guide'; mkdirSync(out, { recursive: true });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let failed = 0;
const ok = (name: string, cond: boolean, extra = '') => { console.log(cond ? 'PASS' : 'FAIL', name, extra); if (!cond) failed++; };
const UA = {
  safari: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1',
  old: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
  kakao: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 KAKAOTALK 11.0.0',
  ipad: 'Mozilla/5.0 (iPad; CPU OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1',
} as const;
const browser = await webkit.launch();
const errs: string[] = [];
async function open(ua: string, w: number, h: number, screen: { width: number; height: number }, query = '?mode=lobby', before?: string): Promise<Page> {
  const ctx = await browser.newContext({ userAgent: ua, viewport: { width: w, height: h }, screen, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await ctx.addInitScript(`Object.defineProperty(screen, 'width', { get: () => ${screen.width} }); Object.defineProperty(screen, 'height', { get: () => ${screen.height} });`);      // setViewportSize would move the screen's numbers too
  if (before) await ctx.addInitScript(before);
  const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + query, { waitUntil: 'domcontentloaded' });
  return p;
}
const card = (p: Page) => p.evaluate(`(() => { const c = document.querySelector('.iv-card'); if (!c || getComputedStyle(document.querySelector('.iv')).display === 'none') return null; const b = c.getBoundingClientRect(); return { inside: b.top >= -1 && b.bottom <= innerHeight + 1 && b.left >= -1 && b.right <= innerWidth + 1, scroll: c.scrollHeight - c.clientHeight, text: c.innerText.replace(/\\n+/g, ' / ') }; })()`) as Promise<{ inside: boolean; scroll: number; text: string } | null>;
const wait = async (p: Page, ms: number) => { const t = Date.now(); for (;;) { const c = await card(p); if (c || Date.now() - t > ms) return { c, ms: Date.now() - t }; await sleep(50); } };
const S = { width: 390, height: 844 };

// upright, as after the QR code
let p = await open(UA.safari, 390, 664, S); let r = await wait(p, 6000);
ok('Safari upright: the card is there at once', !!r.c, `${r.ms} ms`); ok('  it fits, and the turn comes first', !!r.c?.inside && r.c.scroll <= 1 && r.c.text.includes('가로로 돌리기'), r.c?.text);
await sleep(500); await p.screenshot({ path: join(out, 'upright.png') });
await p.setViewportSize({ width: 844, height: 340 }); await sleep(500); r = await wait(p, 500);
ok('turned with the bars still there: the card stays, without the turn', !!r.c?.inside && r.c.scroll <= 1 && !r.c.text.includes('가로로 돌리기'), r.c?.text); await p.screenshot({ path: join(out, 'turned.png') });
await p.setViewportSize({ width: 844, height: 390 }); await sleep(400);
ok('bars hidden: the card is gone, and so is the button', !(await card(p)) && await p.evaluate(`document.querySelector('.fs-btn').hidden`) as boolean); await p.screenshot({ path: join(out, 'hidden.png') });
// on its side from the start, then 'as it is'
p = await open(UA.safari, 844, 340, S); r = await wait(p, 6000); ok('Safari on its side: at once too', !!r.c?.inside, `${r.ms} ms`);
await p.locator('.iv-foot button').last().tap(); await sleep(200); ok("  'as it is' puts it away and the name can be typed", !(await card(p)) && await p.evaluate(`(() => { const b = document.querySelector('[name=nickname]').getBoundingClientRect(); return document.elementFromPoint(b.x + 20, b.y + b.height / 2)?.getAttribute('name') === 'nickname'; })()`) as boolean);
await p.setViewportSize({ width: 844, height: 330 }); await sleep(400); ok('  and it does not come back by itself', !(await card(p)));
await p.locator('.fs-btn').tap(); await sleep(200); ok('  only with the button', !!(await card(p)));
// small phone, old Safari
p = await open(UA.old, 375, 548, { width: 375, height: 667 }); r = await wait(p, 6000); ok('small phone upright, old Safari', !!r.c?.inside && r.c.scroll <= 1, r.c?.text); await sleep(400); await p.screenshot({ path: join(out, 'small-upright.png') });
await p.setViewportSize({ width: 667, height: 331 }); await sleep(500); r = await wait(p, 500); ok('small phone on its side', !!r.c?.inside, `scroll ${r.c?.scroll}`); await p.screenshot({ path: join(out, 'small-turned.png') });
// an old iPhone folds its bars at a push (T5-126). What Safari does with the push can only be seen on a real one; here: the page takes the push, and everything stays in place afterwards
const tall = (q: Page) => q.evaluate(`({ tall: document.documentElement.scrollHeight > innerHeight * 3, y: scrollY, cls: document.documentElement.className, top: [...document.querySelectorAll('.stage, .iv, .wait2d, .entry')].map((e) => Math.round(e.getBoundingClientRect().top)) })`) as Promise<{ tall: boolean; y: number; cls: string; top: number[] }>;
for (const [w, h, full, scr] of [[844, 281, 390, S], [667, 266, 375, { width: 375, height: 667 }], [812, 266, 375, { width: 375, height: 812 }]] as const) {
  p = await open(UA.old, w, h, scr); r = await wait(p, 6000); ok(`old iPhone ${w}x${h}: one push is asked for, and it fits`, !!r.c?.inside && r.c.scroll <= 1 && r.c.text.includes('쓸어 올리기'), r.c?.text); await sleep(900); await p.screenshot({ path: join(out, `push-${w}.png`) });
  let q = await tall(p); ok('  the page can be pushed', q.tall && q.cls.includes('ios-swipe'), JSON.stringify(q));
  await p.evaluate('scrollTo(0, 300)'); await p.setViewportSize({ width: w, height: full }); await sleep(500); q = await tall(p);
  ok('  the bars fold: the card goes by itself, the page is still again and nothing has moved', !(await card(p)) && q.tall && !q.cls.includes('ios-swipe') && q.y > 100 && q.top.every((y) => y === 0), JSON.stringify(q)); await p.screenshot({ path: join(out, `pushed-${w}.png`) });
}
{ // the waiting room (alone, with the mirror): the keyboard of the name brings the bars back
  p = await open(UA.old, 844, 281, S, '?mode=solo&chaser=0&mirror=1'); await wait(p, 8000); await p.evaluate('scrollTo(0, 300)'); await p.setViewportSize({ width: 844, height: 390 }); await sleep(250); await p.setViewportSize({ width: 844, height: 281 });
  await p.waitForSelector('.wait2d', { timeout: 20000 }); let q = await tall(p); ok('the waiting room stands in place on the pushed page', q.y > 100 && q.top.every((y) => y === 0), JSON.stringify(q));
  r = await wait(p, 3000); ok('  the bars are back after the name: asked once more', !!r.c); await p.locator('.iv-foot button').last().tap(); await sleep(300); q = await tall(p); ok("  'as it is': the page is as it was", !q.tall && q.y === 0 && !q.cls.includes('ios-'), JSON.stringify(q));
}
{ // a real finger in Chrome: the push goes through the card, and never through the game
  const cr = await chromium.launch({ channel: 'chrome', headless: true }), ctx = await cr.newContext({ userAgent: UA.old, viewport: { width: 844, height: 281 }, isMobile: true, hasTouch: true });
  await ctx.addInitScript('Object.defineProperty(screen, "width", { get: () => 390 }); Object.defineProperty(screen, "height", { get: () => 844 });');
  const q = await ctx.newPage(); q.on('pageerror', (e) => errs.push(e.message)); await q.goto(`${BASE}?mode=solo&chaser=0&intro=0&debug=1&q=low`, { waitUntil: 'domcontentloaded' }); await q.waitForSelector('.iv-card'); await sleep(500);
  const cdp = await ctx.newCDPSession(q), push = async () => { const a = await q.evaluate('scrollY') as number; const at = (type: 'touchStart' | 'touchMove' | 'touchEnd', y?: number) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: y === undefined ? [] : [{ x: 420, y }] }); await at('touchStart', 220); for (let k = 1; k <= 12; k++) { await at('touchMove', 220 - k * 12); await sleep(16); } await at('touchEnd'); await sleep(400); return (await q.evaluate('scrollY') as number) - a; };
  const one = await push(); ok('a finger pushes the page while the card is open', one > 60, `${one}px`);
  await q.setViewportSize({ width: 844, height: 390 }); await sleep(600); const two = await push(); ok('and not once it has folded', !(await card(q)) && Math.abs(two) < 2, `${two}px`);
  await q.waitForFunction('window.__sehwa && window.__sehwa.night.active && window.__sehwa.night.tell.ready', undefined, { timeout: 90000 }); await sleep(800); const three = await push(), t = await tall(q); ok('nor in the game, which stands in place', Math.abs(three) < 2 && t.y > 60 && t.top.every((y) => y === 0), JSON.stringify(t)); await q.screenshot({ path: join(out, 'push-game.png') });
  const layers = await q.evaluate(`[...document.body.children].filter((e) => { const s = getComputedStyle(e); return s.display !== 'none' && !['fixed', 'static'].includes(s.position) && !['SCRIPT', 'STYLE'].includes(e.tagName); }).map((e) => e.className + ' ' + getComputedStyle(e).position)`); ok('  no layer is left behind on the pushed page', (layers as string[]).length === 0, JSON.stringify(layers));
  await cr.close();
}
// KakaoTalk
p = await open(UA.kakao, 390, 700, S); r = await wait(p, 6000); ok('KakaoTalk: open Safari first', !!r.c?.inside && r.c.text.includes('사파리로 열기'), r.c?.text); await sleep(400); await p.screenshot({ path: join(out, 'kakao.png') });
// a tab that goes back to its seat
p = await open(UA.safari, 844, 340, S, '?mode=lobby', `sessionStorage.setItem('sehwa.session', JSON.stringify({ token: 'x', role: 'student', name: 'a' }))`); r = await wait(p, 1500); ok('a refresh in the middle of the class: no card', !r.c);
// alone: nothing starts behind the card
p = await open(UA.safari, 844, 340, S, '?mode=solo&chaser=0'); r = await wait(p, 8000); await sleep(4000); ok('alone: the waiting room does not start behind the card', !!r.c && !(await p.evaluate(`!!document.querySelector('.wait2d')`))); await p.locator('.iv-foot button').last().tap(); await p.waitForSelector('.wait2d', { timeout: 15000 }).then(() => ok('  and starts when it is put away', true), () => ok('  and starts when it is put away', false));
// not for others
p = await open(UA.ipad, 1180, 740, { width: 820, height: 1180 }); r = await wait(p, 1500); ok('iPad: only the button', !r.c && await p.evaluate(`!!document.querySelector('.fs-btn')`) as boolean);
p = await open(UA.safari, 844, 390, S); r = await wait(p, 1500); ok('nothing in the way: no card', !r.c);
await browser.close();
console.log(failed ? `${failed} FAILED` : 'ALL PASS', '| page errors', errs.length, errs.slice(0, 3));
process.exit(failed ? 1 : 0);
