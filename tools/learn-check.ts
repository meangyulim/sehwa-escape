// '더 알아보기'(T5-128)를 혼자 하기 화면에서 확인한다: 도서관을 풀면 그림이 닫힌 뒤 띠와 노트에 적히고, 그 방에 들어서면 이름표가 뜨고, 풀면 표가 되고, 시간이 모자라면 현관만 남는다.
//   npx tsx tools/learn-check.ts [--base http://localhost:5173/] [--size 874x402] [--shots DIR]
// 공용 개발 서버 5173(또는 실제 주소)이 떠 있어야 한다. 도는 동안 client/src 를 고치지 않는다.
import { mkdirSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright';
import building from '../data/building.json';
import puzzles from '../data/puzzles.json';
import story from '../data/story.json';
import { buildLayout, getRoom } from '../shared/layout';
import type { BuildingDef } from '../shared/types';

const { values: a } = parseArgs({ options: { base: { type: 'string', default: 'http://localhost:5173/' }, size: { type: 'string', default: '874x402' }, shots: { type: 'string', default: '' } } });
const [W, H] = a.size.split('x').map(Number) as [number, number], DEF = Object.fromEntries(puzzles.puzzles.map((q) => [q.id, q])), PLACES = story.learn.places, layout = buildLayout(building as unknown as BuildingDef);
let fails = 0; const check = (ok: boolean, what: string) => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'} ${what}`); };
if (a.shots) mkdirSync(a.shots, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11'] });
const page = await (await browser.newContext({ viewport: { width: W, height: H }, hasTouch: true, isMobile: W < 1100, deviceScaleFactor: 1.5 })).newPage();
page.on('pageerror', (e) => { fails++; console.log('  page error', e.message); });
const run = <T = unknown>(js: string) => page.evaluate(`(() => { const r = window.__solo.room, p = [...r.players.values()][0], h = window.__sehwa, now = performance.timeOrigin + performance.now(); ${js} })()`) as Promise<T>;
const shot = async (n: string) => { if (a.shots) await page.screenshot({ path: `${a.shots}/${n}.png` }); };
const sleep = (ms: number) => page.waitForTimeout(ms);
/** skip = 이야기 종이는 건너뛴다 */
const solve = async (id: string, skip = true) => { await run(`r.solve(p, ${JSON.stringify(DEF[id])}); r.rushes.clear(); r.chasers.clear(); ${skip ? 'r.tells.clear(); h.night.tell.clear();' : ''}`); await sleep(500); };
const until = async (fn: () => Promise<boolean>, ms: number) => { for (const t = Date.now(); Date.now() - t < ms; await sleep(80)) if (await fn()) return true; return false; };
const band = () => page.evaluate(`(() => { const m = document.querySelector('.mb-more'); return m.hidden ? '' : (m.classList.contains('done') ? '✓ ' : '□ ') + [...m.children].filter((c) => getComputedStyle(c).display !== 'none').map((c) => c.textContent).join(''); })()`) as Promise<string>;
const story_ = () => page.locator('.st.on').count().then((n) => n > 0);
const rows = async (name = '') => {
  await run('h.night.puzzle.toggleBook(false);'); await sleep(700); if (name) await shot(name);
  const out = await page.evaluate(`[...document.querySelectorAll('.ms-rows .mrow')].map((r) => (r.querySelector('.chk') ? '✓ ' : '') + (r.querySelector('.mr-text')?.firstChild?.textContent ?? r.textContent))`) as string[];
  await run('h.night.puzzle.close();'); await sleep(400); return out;
};
const go = async (id: string) => { const m = getRoom(layout, id)!, q = m.rect; await run(`r.place(p, { f: '${m.floor}', x: ${(q.x0 + q.x1) / 2}, z: ${(q.z0 + q.z1) / 2}, yaw: 0 }, 'release', now);`); await sleep(2200); };
const tags = () => run<string[]>('return h.night.puzzle.guide().map((g) => g.text);');

await page.addInitScript('window.__name = (f) => f;');
await page.goto(`${a.base}?mode=solo&intro=0&debug=1&q=low`);
await page.waitForFunction('window.__sehwa && window.__sehwa.night.active && window.__sehwa.night.tell.ready', undefined, { timeout: 90000 }); await sleep(800);
await run("r.place(p, { f: '1F', x: 60, z: 0, yaw: Math.PI / 2 }, 'release', now); r.chasers.clear();");
for (const id of ['p-5f-locker', 'p-4f-piano', 'p-4f-hall', 'p-3f-switch', 'p-2f-keybox', 'p-2f-tray']) await solve(id);
await go('2f-computer'); check(!(await tags()).includes(DEF['p-2f-pc']!.title), 'before the library: nothing says the computer is worth a look');
await solve('p-1f-indicator', false);
check(await until(async () => (await band()).includes(story.oneMore.where), 40000), `three keys: ${await band()}`);
check(!(await rows()).some((t) => t.includes(story.learn.title)), 'only the library so far');
await solve('p-1f-library', false);
check(await until(story_, 4000), 'the library picture'); await sleep(3500); await shot('1-story'); check(!(await band()).includes(story.learn.inBook), '  the new line waits for the picture');
check(await until(async () => !(await story_()), 12000) && await until(async () => (await band()).includes(story.learn.inBook), 2500), `after it: ${await band()}`); await sleep(900); await shot('2-band');
const first = await rows('3-todo'); check([story.learn.title, PLACES['p-2f-pc'].where, PLACES['p-b1-circuit'].where, PLACES['p-6f-cafe'].where].every((t) => first.some((r) => r.startsWith(t))), `the notebook: ${first.join(' / ')}`);
check(!first.includes('여벌 하나는 지하에.'), '  the basement is written once');
for (const [id, room] of [['p-2f-pc', '2f-computer'], ['p-b1-circuit', 'b1-physics'], ['p-6f-cafe', '6f-study']] as const) { await go(room); check((await tags()).includes(DEF[id]!.title), `  its name shows in the room: ${DEF[id]!.title}`); if (id === 'p-2f-pc') await shot('4-room'); }
await solve('p-b1-circuit'); await solve('p-2f-pc');
const next = await rows('5-half'); check(next.includes(`✓ ${PLACES['p-2f-pc'].where}`) && next.includes(PLACES['p-b1-earth'].where), `the computer checked, the basement moves on: ${next.join(' / ')}`);
await run("r.endsAt = now + 80000; r.setPhase('playing');"); await sleep(900);
const late = await rows('6-late'); check(!late.some((t) => t.includes(story.learn.title) || t.startsWith('지하')) && !(await band()).includes(story.learn.inBook), `80 seconds left: ${late.join(' / ')} | ${await band()}`);
await run("r.endsAt = now + 900000; r.setPhase('playing');"); await sleep(1500);
await solve('p-b1-earth'); await solve('p-6f-cafe'); await sleep(800);
const all = await rows('7-all'); check(all.filter((t) => t.startsWith('✓')).length >= 7 && (await band()) === `✓ ${story.oneMore.memo}`, `all of it: ${all.join(' / ')} | ${await band()}`);
await browser.close();
console.log(fails ? `${fails} FAILED` : 'ALL PASS'); process.exit(fails ? 1 : 0);
