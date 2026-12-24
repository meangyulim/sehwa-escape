// iPhone full-screen guide check (T5-99, T5-108): the card is the first thing an iPhone sees, whichever way it is held, and never gets in the way elsewhere.
//   npx tsx tools/ios-guide-check.ts [base] [out folder]   (dev server 5173 must be running)
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { webkit, type Page } from 'playwright';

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
