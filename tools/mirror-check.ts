// 대기실의 거울(T5-118)과 내보내기(T5-117): 자기 서버(8799)에서 학생 둘과 교사 하나로 처음부터 눌러 본다.
//   npx tsx tools/mirror-check.ts [--base http://localhost:5173/] [--size 874x293] [--shots DIR]
// 공용 개발 서버 5173(또는 실제 주소)이 떠 있어야 한다. 8787 은 건드리지 않는다.
import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { connect } from 'node:net';
import { parseArgs } from 'node:util';
import { chromium, type Page } from 'playwright';
import { packLook, readLook } from '@sehwa/shared/look';
import { STYLE_BIT } from '@sehwa/shared/protocol';
import lines from '../data/lines.json';
import { pickTeam } from './lib/pickTeam.ts';

const { values: a } = parseArgs({ options: { base: { type: 'string', default: 'http://localhost:5173/' }, size: { type: 'string', default: '874x293' }, shots: { type: 'string' } } });
const [W, H] = a.size.split('x').map(Number) as [number, number], PORT = 8799, pin = String(100000 + (randomBytes(3).readUIntBE(0, 3) % 900000)), ui = lines.ui, errors: string[] = [];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms)); let fails = 0;
const check = (ok: boolean, what: string, x: unknown = '') => { if (!ok) fails++; console.log(ok ? 'PASS' : 'FAIL', what, x); };
const up = () => new Promise<boolean>((res) => { const s = connect(PORT, '127.0.0.1').once('connect', () => { s.destroy(); res(true); }).once('error', () => res(false)); });
if (a.shots) mkdirSync(a.shots, { recursive: true });
if (await up()) throw Error(`port ${PORT} already in use`);
const game = spawn(process.execPath, [...process.execArgv, 'server/src/index.ts'], { stdio: 'ignore', env: { ...process.env, PORT: String(PORT), TEACHER_PIN: pin } });
try {
  for (let i = 0; i < 75 && !(await up()); i++) await sleep(200);
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11'] });
  const tab = async (w: number, h: number, q: string): Promise<Page> => {
    const p = await (await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, isMobile: w < 1000 })).newPage();
    p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('localhost:9/')) errors.push(m.text().slice(0, 140)); });
    await p.addInitScript(`window.__name = (f) => f; localStorage.setItem('sehwa.serverUrl', 'ws://localhost:${PORT}'); window.__ws = []; window.__gl = [];
      { const W = window.WebSocket; window.WebSocket = class extends W { constructor(u) { super(window.__asleep && String(u).includes('${PORT}') ? 'ws://localhost:9' : u); window.__ws.push(this); } };
        const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...r) { const c = g.call(this, t, ...r); if (c && /webgl/.test(t) && !window.__gl.includes(c)) window.__gl.push(c); return c; }; }`); await p.goto(`${a.base}${q}`); await sleep(1200); return p;
  };
  const shot = async (p: Page, n: string) => { if (a.shots) await p.screenshot({ path: `${a.shots}/${n}.png` }); };
  const join = async (p: Page, name: string) => { if (await p.locator('.iv button').count()) await p.locator('.iv button').last().tap().catch(() => undefined); await p.fill('[name=nickname]', name); await p.click('form .key'); await sleep(1000); };
  const s1 = await tab(W, H, '?mode=lobby&debug=1&q=low'), s2 = await tab(W, H, '?mode=lobby&debug=1&q=low'), open = (p: Page) => p.locator('.dress-back.on').count().then((n) => n === 1);
  // 화면이 꺼진 태블릿: 연결이 끊기고, 켤 때까지 다시 붙지 못한다
  const sleepTab = async (p: Page) => { await p.evaluate('window.__asleep = true; window.__ws.at(-1).close()'); await sleep(700); }, wakeTab = async (p: Page) => { await p.evaluate('window.__asleep = false; window.dispatchEvent(new Event("online"))'); await sleep(2600); };
  await join(s2, '나래'); check(await s2.locator('form.gate.waiting').count() === 1, 'a student types the name before the class is open: waits');
  const teacher = await tab(1180, 820, '?mode=teacher&debug=1'); await teacher.fill('[name=pin]', pin); await teacher.click('form .key'); await teacher.waitForSelector('.desk'); await sleep(500);
  await s2.waitForSelector('.wait2d', { timeout: 8000 }); check(true, '  and comes in when the teacher opens it');
  const pick = (p: Page, row: number, i: number) => p.locator('.dr-row').nth(row).locator('.dr-o').nth(i).tap(), done = (p: Page) => p.locator('.dr-head .key').tap(), alert = (p: Page) => p.locator('p[role=alert]').first().innerText();

  // ---------- 거울 ----------
  await join(s1, '가온'); check(!(await open(s1)), 'no mirror before a room is chosen'); await pickTeam(s1, 1);
  await s1.waitForSelector('.dress-back.on', { timeout: 6000 }); await s1.waitForSelector('.dr-glass:not(.wait)', { timeout: 30000 }); await sleep(800); check(true, 'the mirror opens by itself in the room'); await shot(s1, 'mirror');
  const cut = await s1.evaluate(`(() => { const s = document.querySelector('.dress').getBoundingClientRect(); return [...document.querySelectorAll('.dress button, .dress small, .dress h3, .dr-gain')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.right > s.right + 1 || r.bottom > Math.min(s.bottom, innerHeight) + 1 || r.top < s.top - 1); }).map((e) => e.textContent); })()`) as string[]; check(!cut.length && await s1.evaluate('document.querySelector(".dress").getBoundingClientRect().bottom <= innerHeight') as boolean, 'everything fits the screen', cut.join(' / '));
  const picture = () => s1.locator('.dr-glass canvas').screenshot(); const before = await picture(); await pick(s1, 0, 1); await pick(s1, 1, 2); await pick(s1, 2, 1); await pick(s1, 3, 3); await s1.locator('.dr-check').nth(1).tap(); await sleep(1500); check(!before.equals(await picture()), 'the picture in the mirror changes'); await shot(s1, 'chosen');
  const box = (await s1.locator('.dr-glass').boundingBox())!, still = await picture(); await s1.mouse.move(box.x + box.width * .3, box.y + box.height / 2); await s1.mouse.down(); for (let i = 1; i <= 10; i++) { await s1.mouse.move(box.x + box.width * (.3 + .05 * i), box.y + box.height / 2); await sleep(16); } await s1.mouse.up(); await sleep(700); check(!still.equals(await picture()), 'pushing it turns the student'); await shot(s1, 'turned');
  await done(s1); await sleep(1800); const line = await s1.locator('.dr-strip span').innerText(), D = ui.dress; check(line === [D.hair.of[1], D.deco.of[1], D.wear.of[3], ui.style.earring].join(' · '), 'the waiting room says what I chose', line); check(await s1.locator('.dress-back').count() === 0, 'closed');
  await s1.reload(); await s1.waitForSelector('.wait2d'); await sleep(2500); check(!(await open(s1)) && await s1.locator('.dr-strip span').innerText() === line, 'after a reload: the same look, and the mirror does not open again');
  const gl = () => s1.evaluate('window.__gl.filter((c) => !c.isContextLost()).length + "/" + window.__gl.length'); await s1.locator('.dr-strip .key').tap(); await s1.waitForSelector('.dr-glass:not(.wait)', { timeout: 30000 }); await done(s1); await sleep(300); const first = await gl();
  for (let i = 0; i < 18; i++) { await s1.locator('.dr-strip .key').tap(); await s1.waitForSelector('.dr-glass:not(.wait)', { timeout: 30000 }); await done(s1); await s1.waitForSelector('.dress-back', { state: 'detached' }); } check(await gl() === first, 'opened 18 more times: no new drawing context (an iPhone keeps sixteen, then drops the oldest: the game)', `${first} -> ${await gl()}`);

  // ---------- 내보내기 ----------
  await pickTeam(s2, 1); await s2.waitForSelector('.dress-back.on', { timeout: 6000 }); const name = (n: string) => teacher.locator('.lobby-board button', { hasText: n }).last();
  const sendOut = async (n: string, which: number) => { await name(n).click(); await teacher.locator('.send-out').click(); await sleep(200); if (!which) await shot(teacher, 'ask'); await teacher.locator('.out-row .key').nth(which).click(); await sleep(2600); };
  await sendOut('나래', 1); check(await s2.locator('form.gate').count() === 1 && await alert(s2) === ui.barred, 'kept out (the one who was waiting before the class opened)', await alert(s2)); await shot(s2, 'kept-out'); check(!(await teacher.locator('.lobby-board').innerText()).includes('나래'), '  gone from the board');
  await join(s2, '몰래'); check(await s2.locator('.wait2d').count() === 0, '  another name does not help'); check((await teacher.locator('.lobbyboard .barred').innerText()).includes(ui.out.list.replace('{n}', '1')), '  the teacher sees how many'); await shot(teacher, 'barred');
  await teacher.locator('.lobbyboard .barred button').click(); await sleep(400); await join(s2, '나래'); check(await s2.locator('.wait2d').count() === 1, '  let in again'); await pickTeam(s2, 1); await sleep(800);
  await sendOut('나래', 0); check(await alert(s2) === ui.kicked, 'sent out: back at the entrance', await alert(s2)); await join(s2, '나래'); check(await s2.locator('.wait2d').count() === 1, '  can come back'); await pickTeam(s2, 1); await sleep(800);
  await sleepTab(s2); await sendOut('나래', 0); await wakeTab(s2); check(await s2.locator('form.gate').count() === 1 && await alert(s2) === ui.kicked, 'sent out while the tablet was asleep: hears so when it wakes', await alert(s2).catch(() => 'no message')); await join(s2, '나래'); await pickTeam(s2, 1); await sleep(800);
  await sleepTab(s2); await sendOut('나래', 1); await wakeTab(s2); check(await alert(s2).catch(() => '') === ui.barred, 'kept out while asleep', await alert(s2).catch(() => 'no message')); await teacher.locator('.lobbyboard .barred button').click(); await sleep(400); await join(s2, '나래'); await pickTeam(s2, 1);

  // ---------- 시작하면 저절로 닫히고, 친구는 고른 모습으로 ----------
  await s2.locator('.dr-strip .key').tap(); await s2.waitForSelector('.dress-back.on'); for (const p of [s1, s2]) await p.waitForFunction(`document.querySelector('.wait2d .ready')?.classList.contains('done')`, undefined, { timeout: 90000 }); await sleep(3200);
  await pick(s2, 0, 2); await s2.locator('.dr-check').nth(1).tap(); await teacher.locator('header .key.amber').click(); await sleep(2500); check(await s2.locator('.dress-back').count() === 0, 'the class starts: the mirror closes by itself');
  await s2.waitForFunction('window.__sehwa && window.__sehwa.night.active && window.__sehwa.night.tell.ready', undefined, { timeout: 60000 }); await sleep(1500);
  const drawn = await s2.evaluate('[...window.__sehwa.remote.others.values()].map((r) => r.look)') as number[]; check(drawn.includes(packLook({ hair: 1, tone: 2, deco: 1, hoodie: 2 })), 'my friend is drawn the way they chose', drawn);
  await s1.waitForFunction('window.__sehwa && window.__sehwa.night.active', undefined, { timeout: 60000 }); await sleep(1500); const late = await s1.evaluate('[...window.__sehwa.remote.others.values()].map((r) => [r.look, r.style])') as number[][]; check(late.some(([l, st]) => readLook(l)?.hair === 2 && st === STYLE_BIT.EARRING), 'what was pressed in the last moment before the start counts', late);
  await teacher.locator('.move-team').click(); await teacher.locator('.ranks td button', { hasText: '가온' }).click(); await teacher.locator('.send-out').click(); await teacher.locator('.out-row .key').first().click(); await sleep(3000); check(await s1.locator('form.gate').count() === 1, 'sending out works at night too'); check(await s2.evaluate('window.__sehwa.remote.others.size') === 0, '  and nobody is left drawn of those who went'); check(await s2.evaluate('window.__sehwa.night.active') as boolean, '  the others play on');
  await browser.close();
} finally { if (game.pid !== undefined) spawnSync('taskkill', ['/pid', String(game.pid), '/T', '/F'], { stdio: 'ignore' }); }
console.log(`${fails ? `${fails} FAILED` : 'ALL PASS'} | page errors ${errors.length} ${errors.slice(0, 3).join(' | ')}`);
process.exit(fails || errors.length ? 1 : 0);
