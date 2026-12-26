// 회전 빠르기(T5-129): 엄지로 미는 빠르기마다 몇 도 도나, 단추로 바꾸면 바로 달라지나, 새로 열어도 남나, 위쪽 단추 줄이 다른 것과 겹치지 않나.
//   npx tsx tools/look-check.ts [--base http://localhost:5173/] [--shots DIR] [--webkit]
import { mkdirSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { chromium, webkit, type CDPSession, type Page } from 'playwright';
import lines from '../data/lines.json';

const { values: a } = parseArgs({ options: { base: { type: 'string', default: 'http://localhost:5173/' }, shots: { type: 'string' }, webkit: { type: 'boolean', default: false } } });
const LONG = '밤하늘을걷는아이들조', T = lines.ui.look, sleep = (ms: number) => new Promise((r) => setTimeout(r, ms)), errs: string[] = []; let failed = 0;
const ok = (what: string, pass: boolean, x: unknown = '') => { if (!pass) failed++; console.log(pass ? 'PASS' : 'FAIL', what, x); };
if (a.shots) mkdirSync(a.shots, { recursive: true });
const b = a.webkit ? await webkit.launch() : await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11'] });
const yaw = (p: Page) => p.evaluate('window.__sehwa.player.yaw') as Promise<number>, pitch = (p: Page) => p.evaluate('window.__sehwa.player.pitch') as Promise<number>;
async function night(p: Page) {
  await p.goto(`${a.base}?mode=solo&intro=0&debug=1&chaser=0&difficulty=easy&q=low`);
  await p.waitForSelector('.lobby:not(.dismissed) .memo-band', { timeout: 90000 }); await sleep(1500);
}
/** 엄지로 px 를 ms 동안. 신호마다 때를 적어 보낸다(보내는 쪽이 늦어도 빠르기가 흔들리지 않게) */
async function swipe(p: Page, cdp: CDPSession, from: { x: number; y: number }, px: number, ms: number, up = false): Promise<number> {
  await p.evaluate('window.__sehwa.player.pitch = 0'); const y0 = await yaw(p), t0 = Date.now() / 1000, n = Math.max(4, Math.round(ms / 16.7));
  const at = (k: number) => ({ x: from.x - (up ? 0 : px * k), y: from.y + (up ? px * k : 0), id: 2 });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at(0)], timestamp: t0 });
  for (let i = 1; i <= n; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [at(i / n)], timestamp: t0 + ms * i / n / 1000 });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [], timestamp: t0 + (ms + 8) / 1000 }); await sleep(200);
  return Math.abs(up ? await pitch(p) : await yaw(p) - y0) * 180 / Math.PI;
}
const SIZES: readonly (readonly [w: number, h: number, edge?: number])[] = [[844, 390], [874, 402, 62], [874, 293], [874, 330, 62], [667, 375], [667, 331], [1180, 820], [1366, 768]];
for (const [W, H, edge = 0] of SIZES) {
  const tag = `${W}x${H}${edge ? ' with the iPhone edges' : ''}`, pc = W === 1366, ctx = await b.newContext({ viewport: { width: W, height: H }, ...(pc ? {} : { hasTouch: true, isMobile: true }), deviceScaleFactor: 2 }), p = await ctx.newPage();
  p.on('pageerror', (e) => errs.push(e.message)); await p.addInitScript('window.__name = (f) => f;');
  if (edge && !a.webkit) await (await ctx.newCDPSession(p)).send('Emulation.setSafeAreaInsetsOverride' as never, { insets: { top: 0, left: edge, right: edge, bottom: 21 } } as never);
  await night(p); await p.evaluate(`document.querySelector('.lobby .team b').textContent = '${LONG}'`); await sleep(150);
  const shot = async (n: string) => { if (a.shots) await p.screenshot({ path: `${a.shots}/${W}x${H}-${n}.png` }); }, press = (s: string) => pc ? p.locator(s).click({ timeout: 4000 }) : p.locator(s).tap({ timeout: 4000 });
  // 겹침: 단추와 띠가 다른 것 위에 앉지 않는다
  const hit = (s: string, others: readonly string[]) => p.evaluate(`(() => { const vis = (e) => { const c = getComputedStyle(e); return c.visibility !== 'hidden' && c.display !== 'none' && e.getBoundingClientRect().width > 0; }, r = (e) => e.getBoundingClientRect(), m = r(document.querySelector('${s}')); return ${JSON.stringify(others)}.filter((q) => [...document.querySelectorAll(q)].some((e) => vis(e) && !(r(e).right <= m.left || r(e).left >= m.right || r(e).bottom <= m.top || r(e).top >= m.bottom))); })()`) as Promise<string[]>;
  const HUD = ['.lobby .team', '.lobby .team *', '.memo-band', '.night-clock', '.minimap', '.tc-btn', '.memo-bar'];
  ok(`${tag} the button is up`, await p.locator('.look-btn').isVisible()); const over = await hit('.look-btn', [...HUD, '.snd-btn', '.fs-btn']); ok(`${tag} the button is on nothing else`, !over.length, over.join());
  await shot('button'); await press('.look-btn'); await sleep(250); const on = await hit('.look-bar', HUD); ok(`${tag} the strip opens on nothing else`, await p.locator('.look-bar').isVisible() && !on.length, on.join()); await shot('strip');
  const small = await p.evaluate(`[...document.querySelectorAll('.look-bar button')].filter((e) => { const r = e.getBoundingClientRect(); return r.width < 44 || r.height < 44; }).length`); ok(`${tag} every button takes a thumb`, small === 0);
  ok(`${tag} '${T.levels[1]}' is on to begin with`, await p.locator('.look-bar [aria-pressed="true"]').innerText() === T.levels[1]);
  if (!pc && !a.webkit) {
    const cdp = await ctx.newCDPSession(p), R = { x: Math.round(W * .74), y: Math.round(H * .45) }, px = Math.min(150, W * .22), was = px * .0045 * 180 / Math.PI;
    const slow = await swipe(p, cdp, R, 40, 700), mid = await swipe(p, cdp, R, px, 260), flick = await swipe(p, cdp, R, px, 100), up = await swipe(p, cdp, { x: R.x, y: H * .3 }, 100, 180, true), side = await swipe(p, cdp, R, 100, 180);
    ok(`${tag} a slow push stays as fine as before`, Math.abs(slow - 40 * .0045 * 57.3) < 2, `${slow.toFixed(1)}°`); ok(`${tag} one swipe of ${Math.round(px)} px`, mid > was * 1.5, `${mid.toFixed(0)}° (was ${was.toFixed(0)}°)`); ok(`${tag} a flick goes further`, flick > mid * 1.15, `${flick.toFixed(0)}°`);
    ok(`${tag} up and down speeds up less`, up < side * .85, `${up.toFixed(0)}° against ${side.toFixed(0)}°`);
    await press('.look-bar [data-i="2"]'); const fast = await swipe(p, cdp, R, px, 260); await press('.look-bar [data-i="0"]'); const calm = await swipe(p, cdp, R, px, 260);
    ok(`${tag} the strip stays while trying, and each step is felt at once`, fast > mid * 1.35 && calm < mid * .75 && await p.locator('.look-bar').isVisible(), `${T.levels.join('/')} ${calm.toFixed(0)}° ${mid.toFixed(0)}° ${fast.toFixed(0)}°`);
  } else {
    const drag = async () => { const y0 = await yaw(p); await p.mouse.move(W * .75, H * .5); await p.mouse.down(); for (let i = 1; i <= 20; i++) await p.mouse.move(W * .75 - i * 15, H * .5); await p.mouse.up(); await sleep(200); return Math.abs(await yaw(p) - y0) * 180 / Math.PI; };
    if (pc) { const mid = await drag(); await press('.look-bar [data-i="2"]'); const fast = await drag(); ok(`${tag} mouse: 300 px`, Math.abs(mid - 103) < 6 && fast > mid * 1.35, `${mid.toFixed(0)}° (was 77°), ${T.levels[2]} ${fast.toFixed(0)}°`); }
    await press('.look-bar [data-i="0"]');
  }
  await press('.look-bar .shut'); await sleep(200); ok(`${tag} ✕ folds it and the round buttons are back`, !(await p.locator('.look-bar').isVisible()) && await p.locator('.look-btn').isVisible() && await p.locator('.snd-btn').isVisible());
  await p.evaluate('window.__sehwa.night.puzzle.showNotes()'); await sleep(500); ok(`${tag} gone while a paper is open`, !(await p.locator('.look-btn').isVisible())); await p.evaluate('window.__sehwa.night.puzzle.close()'); await sleep(500); ok(`${tag} and back after it`, await p.locator('.look-btn').isVisible());
  await night(p); await press('.look-btn'); await sleep(200); ok(`${tag} the choice is still there next time`, await p.locator('.look-bar [aria-pressed="true"]').innerText() === T.levels[0]);
  await ctx.close();
}
await b.close();
console.log(failed ? `${failed} FAILED` : 'ALL PASS', '| page errors', errs.length, errs.slice(0, 3)); process.exit(failed || errs.length ? 1 : 0);
