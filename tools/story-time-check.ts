// 스토리 시간(T5-125)을 실제 판에서 손가락으로 잰다: 풀면 화면 가득 뜨고, 그동안 걷기·단추·지도가 쉬고, 저절로 닫히고, 엄지를 대고 있었으면 바로 걷고, 교무부장님은 닫힌 뒤 3초까지 서 계시고,
// 셋째 열쇠면 명단이 이어지고 그 뒤에야 할 일 둘째 줄과 경보가 온다. 일시정지 동안에는 닫히지 않는다.
//   npx tsx tools/story-time-check.ts [--base http://localhost:5173/] [--shots DIR]       도는 동안 client/src 를 고치지 않는다.
import { mkdirSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright';
import { STORY } from '../shared/constants';
import puzzles from '../data/puzzles.json';

const { values: a } = parseArgs({ options: { base: { type: 'string', default: 'http://localhost:5173/' }, shots: { type: 'string' } } });
const DEF = Object.fromEntries((puzzles as unknown as { puzzles: { id: string }[] }).puzzles.map((q) => [q.id, q])), W = 1028, H = 444;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const errors: string[] = [], check = (ok: boolean, what: string) => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'} ${what}`); };
if (a.shots) mkdirSync(a.shots, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11'] });
const ctx = await browser.newContext({ viewport: { width: W, height: H }, hasTouch: true, isMobile: true }), page = await ctx.newPage(), cdp = await ctx.newCDPSession(page);
page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)); });
await cdp.send('Emulation.setSafeAreaInsetsOverride' as never, { insets: { top: 0, left: 62, right: 62, bottom: 21 } } as never);
await page.addInitScript('window.__name = (f) => f;');
const run = <T>(js: string) => page.evaluate(`(() => { const S = window.__solo, r = S.room, p = [...r.players.values()][0], h = window.__sehwa, wk = r.worldKey(p), c = r.chasers.get(wk), now = performance.timeOrigin + performance.now(); ${js} })()`) as Promise<T>;
const touch = (type: string, pts: { x: number; y: number; id: number }[]) => cdp.send('Input.dispatchTouchEvent', { type: type as 'touchStart', touchPoints: pts });
const shot = async (n: string) => { if (a.shots) await page.screenshot({ path: `${a.shots}/${n}.png` }); };
const solve = (id: string) => run(`r.solve(p, ${JSON.stringify(DEF[id])});`);
const up = (id: string, ms = 9000) => page.waitForSelector(`.st.on[data-id="${id}"]`, { timeout: ms }).then(() => true, () => false);
const gone = (ms = 12000) => page.waitForFunction("!document.querySelector('.st.on')", undefined, { timeout: ms, polling: 30 }).then(() => true, () => false);

await page.goto(`${a.base}?mode=solo&intro=0&debug=1&q=low`);
await page.waitForFunction('window.__sehwa && window.__sehwa.night.active && window.__sehwa.night.tell.ready', undefined, { timeout: 90000 }); await sleep(800);
await run("h.night.tell && 0; r.place(p, { f: '4F', x: 40, z: 0, yaw: Math.PI / 2 }, 'release', now); p.graceUntil = 0;"); await sleep(1500);
// 7 m 앞에서 쫓기 시작한 교무부장님
await run("c.floor = '4F'; c.pos.x = 47; c.pos.z = 0; c.yaw = Math.PI; c.tasks = []; c.spot = null; c.open = null; c.pauseS = 0; p.graceUntil = 0;");
const chased = await page.waitForFunction("(() => { const r = window.__solo.room, p = [...r.players.values()][0]; return r.chasers.get(r.worldKey(p)).mode === 'CHASE'; })()", undefined, { timeout: 15000, polling: 50 }).then(() => true, () => false);
check(chased, 'she has seen me and runs');
let t0 = Date.now(); await solve('p-5f-locker');
check(await up('p-5f-locker'), `the page is up after ${((Date.now() - t0) / 1000).toFixed(1)} s`); t0 = Date.now(); await sleep(500); await shot('locker');
const her = () => run<{ x: number; z: number; mode: string; st: string }>('return { x: c.pos.x, z: c.pos.z, mode: c.mode, st: p.state };'), at0 = await her(), me0 = await run<{ x: number }>('return { x: h.player.pos.x };');
check(at0.st === 'free' && at0.mode === 'CHASE', `caught in mid-chase: ${JSON.stringify(at0)}`);
// 단추·지도·노트 위를 눌러 본다
for (const s of ['.tc-act', '.tc-run', 'button.minimap', '.mb-open, .memo-band']) { const b = await page.locator(s).first().boundingBox().catch(() => null); if (b) await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); await sleep(60); }
const quiet = await run<{ map: boolean; book: boolean; run: boolean }>("return { map: !!document.querySelector('.map-sheet.open, .big-map.open'), book: h.night.puzzle.bookOpen, run: h.input.runLatched };");
check(!quiet.map && !quiet.book && !quiet.run, `nothing under it can be pressed ${JSON.stringify(quiet)}`);
await page.keyboard.press('KeyC'); await page.keyboard.press('KeyM'); await page.keyboard.press('KeyN'); check(!(await run<boolean>('return h.player.crouching || h.night.puzzle.bookOpen;')), 'keys rest too');
await touch('touchStart', [{ x: 210, y: 320, id: 5 }]); for (let k = 1; k <= 6; k++) { await touch('touchMove', [{ x: 210, y: 320 - k * 10, id: 5 }]); await sleep(30); }
await sleep(600); check(Math.abs((await run<{ x: number }>('return { x: h.player.pos.x };')).x - me0.x) < .01, 'a thumb on the stick does not walk yet');
check(await gone(), `it closes by itself after ${((Date.now() - t0) / 1000).toFixed(1)} s`); const shut = Date.now();
await sleep(700); const me1 = await run<{ x: number; z: number }>('return { x: h.player.pos.x, z: h.player.pos.z };'); check(Math.hypot(me1.x - me0.x, me1.z) > .5, `the same thumb walks at once (${Math.hypot(me1.x - me0.x, me1.z).toFixed(2)} m)`);
await touch('touchEnd', []);
const at1 = await her(); check(at1.x === at0.x && at1.z === at0.z, 'she has not moved a step');
await page.waitForFunction(`(() => { const r = window.__solo.room, p = [...r.players.values()][0]; return r.chasers.get(r.worldKey(p)).pos.x !== ${at0.x}; })()`, undefined, { timeout: 12000, polling: 30 }).catch(() => undefined);
const waited = (Date.now() - shut) / 1000; check(waited > STORY.CALM_S - .5 && waited < STORY.CALM_S + 1.2, `she goes on ${waited.toFixed(1)} s after it closed`);

// 문제 종이를 편 조원: 종이는 그 아래 그대로 있다
await run("c.floor = 'B1'; c.pos.x = 20; c.pos.z = 0; c.mode = 'PATROL'; c.target = null; c.tasks = []; if (p.state === 'caught') r.release(p, null, now); h.night.puzzle.toggleBook(true);"); await sleep(700);
await solve('p-4f-piano'); check(await up('p-4f-piano'), 'the book is open: the page comes over it'); await sleep(300); await shot('piano'); await gone(); await sleep(300);
check(await run<boolean>('return h.night.puzzle.bookOpen;'), 'the book is still open underneath'); await run('h.night.puzzle.close();');

// 일시정지
await sleep(STORY.CALM_S * 1000); await solve('p-3f-switch'); await up('p-3f-switch'); await sleep(1500); await run("r.admin({ conn: { send() {} } }, 'pause', undefined, now);"); await sleep(9000);
check(await page.locator('.st.on').count() === 1, 'paused for 9 s: still there'); await shot('paused'); await run("r.admin({ conn: { send() {} } }, 'resume', undefined, now);"); const r0 = Date.now(); await sleep(1500);
check(await page.locator('.st.on').count() === 1, 'it goes on where it was'); await gone(); check(Date.now() - r0 < 7500, `and closes ${((Date.now() - r0) / 1000).toFixed(1)} s after the pause`);

// 셋째 열쇠: 그림 → 명단 → 할 일 둘째 줄 → 경보
await sleep(STORY.CALM_S * 1000); await solve('p-2f-keybox'); await up('p-2f-keybox'); await gone();
await solve('p-2f-tray'); await up('p-2f-tray'); await gone(); await run("r.prog(p.team).keys.push('A');"); await solve('p-1f-indicator');
check(await up('p-1f-indicator'), 'the third key: its picture'); await sleep(400); await shot('third'); check(!(await run<boolean>("return document.querySelector('.memo-band').classList.contains('two') || !!document.querySelector('.nt-rush.on');")), 'no alarm and no second line yet');
check(await up('list', 12000), 'then the list of tonight'); await sleep(STORY.LIST_S * 1000 - 1600); await shot('list'); await gone(); const l0 = Date.now(); await sleep(500);
check(await run<boolean>("return document.querySelector('.memo-band').classList.contains('two');"), 'the second line is written when it closes');
check(await page.waitForSelector('.nt-rush.on', { timeout: 3000 }).then(() => true, () => false), `the alarm comes ${((Date.now() - l0) / 1000).toFixed(1)} s after`); await shot('rush');
console.log(`${fails ? `${fails} FAILED` : 'ALL PASS'} | page errors ${errors.length} ${errors.slice(0, 3).join(' | ')}`);
await browser.close(); process.exit(fails || errors.length ? 1 : 0);
