// 노트의 편지를 손가락으로 끌어 읽을 수 있나(T5-115) + 잡혀 앉은 동안의 큰 단추가 노트를 펴나(T5-116).
//   npx tsx tools/note-check.ts [--base http://localhost:5173/] [--size 874x293] [--shots DIR]
import { mkdirSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright';
import puzzles from '../data/puzzles.json';
import story from '../data/story.json';
import lines from '../data/lines.json';

const { values: a } = parseArgs({ options: { base: { type: 'string', default: 'http://localhost:5173/' }, size: { type: 'string', default: '874x293' }, shots: { type: 'string' } } });
const [W, H] = a.size.split('x').map(Number) as [number, number], sleep = (ms: number) => new Promise((r) => setTimeout(r, ms)), errors: string[] = [];
let fails = 0; const check = (ok: boolean, what: string, x: unknown = '') => { if (!ok) fails++; console.log(ok ? 'PASS' : 'FAIL', what, x); };
if (a.shots) mkdirSync(a.shots, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11'] });
const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }), page = await ctx.newPage(), cdp = await ctx.newCDPSession(page);
page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 140)); });
await page.addInitScript('window.__name = (f) => f;'); await page.goto(`${a.base}?mode=solo&chaser=0&intro=0&debug=1&q=low`);
await page.waitForFunction('window.__sehwa && window.__sehwa.night.active && window.__sehwa.night.tell.ready', undefined, { timeout: 90000 }); await sleep(1500);
const run = (js: string) => page.evaluate(`(() => { const r = window.__solo.room, p = [...r.players.values()][0], n = window.__sehwa.night; ${js} })()`) as Promise<unknown>;
const shot = async (n: string) => { if (a.shots) await page.screenshot({ path: `${a.shots}/${n}.png` }); };
await run(`n.tell.begin(); for (const d of ${JSON.stringify(puzzles.puzzles)}) r.solve(p, d);`); await sleep(600); await run('r.tells.clear(); r.rushes.clear(); n.tell.clear();');

const box = () => page.evaluate(`(() => { const e = document.querySelector('.nb-read'), q = e.getBoundingClientRect(); return { top: Math.round(e.scrollTop), room: e.scrollHeight - e.clientHeight, x: q.left + q.width / 2, y: q.top, h: q.height, up: e.classList.contains('up'), more: e.classList.contains('more') }; })()`) as Promise<{ top: number; room: number; x: number; y: number; h: number; up: boolean; more: boolean }>;
async function drag(from: number, to: number) {
  const q = await box(), at = (k: number) => ({ x: q.x, y: q.y + q.h * k, id: 1 });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at(from)] });
  for (let i = 1; i <= 14; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [at(from + (to - from) * i / 14)] }); await sleep(16); }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(600);
}
let long = 0;
for (const d of story.diary) {
  await run(`n.puzzle.close(); n.puzzle.showNotes(${JSON.stringify(d.id)});`); await sleep(450);
  if (!(await page.locator('.nb-read').count())) continue;
  const b = await box(); if (b.room < 8) continue;
  long++;
  let t = b; for (let k = 0; k < 8 && t.top < t.room - 1; k++) { await drag(.85, .15); const n = await box(); if (n.top === t.top) break; t = n; }
  check(t.top >= t.room - 1 && t.up && !t.more, `'${d.time}': dragged down to the end of the letter`, `${t.top}/${t.room} px`); if (long === 1) await shot('letter-end');
  for (let k = 0; k < 8 && (await box()).top > 0; k++) await drag(.15, .85); check((await box()).top === 0, '  and back up'); check(await page.locator('.note-sheet.open').count() === 1, '  the notebook stays open');
}
check(long > 0, `letters longer than the page: ${long}`); check(await page.locator('.nb-down').count() === 0, "no 'more' button");

await run('n.puzzle.close(); r.catchPlayer(p, performance.timeOrigin + performance.now());'); await page.waitForSelector('body.seated', { timeout: 30000 }); await sleep(1500);
const label = () => page.locator('.tc-act').innerText(); check((await label()).trim() === lines.ui.puzzle.seatNote, 'in the waiting seat the big button says', await label()); await shot('seat');
await page.locator('.tc-act').tap(); await sleep(700); check(await page.locator('.note-sheet.open').count() === 1, 'it opens the notebook'); await shot('seat-note');
if (await page.locator('.tc-act').isVisible()) { check((await label()).trim() === story.cover.close, '  and then says', await label()); await page.locator('.tc-act').tap({ timeout: 3000 }).catch(() => undefined); await sleep(500); check(await page.locator('.note-sheet.open').count() === 0, '  pressed again: closed'); }
console.log(`${fails ? `${fails} FAILED` : 'ALL PASS'} | page errors ${errors.length} ${errors.slice(0, 3).join(' | ')}`);
await browser.close(); process.exit(fails || errors.length ? 1 : 0);
