// T5-143: a free class from end to end in real browsers: students make rooms and start them, somebody comes late, a room plays again, the teacher's
// desk per room, the front screen, finishing, the class's finds going on, and the next class. The server runs inside this tool with a random PIN and
// a throwaway file of classes; finds are put in on the server, because this looks at the screens (solving is server/src/hall.test.ts).
// npx tsx tools/free-check.ts [--base http://localhost:5173/] [--out DIR] [--port 8798]
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { randomBytes } from 'node:crypto';
import { parseArgs } from 'node:util';
import { chromium, type Browser, type Page } from 'playwright';
import WebSocket from 'ws';
import type { C2S, S2C } from '@sehwa/shared/protocol';
import { startServer } from '../server/src/index.ts';
import type { Hall } from '../server/src/hall.ts';
import { openClass } from './lib/desk.ts';

const { values: args } = parseArgs({ options: { base: { type: 'string', default: 'http://localhost:5173/' }, out: { type: 'string', default: 'tools/out/free' }, port: { type: 'string', default: '8798' } } });
const out = resolve(args.out), port = Number(args.port), pin = randomBytes(5).toString('hex');
mkdirSync(out, { recursive: true });
const dir = mkdtempSync(join(tmpdir(), 'sehwa-free-')), file = join(dir, 'classes.json');
const sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
let bad = 0;
const check = (ok: boolean, what: string) => { if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'} ${what}`); };
async function until(what: string, fn: () => boolean | Promise<boolean>, ms = 15000): Promise<void> {
  const t = Date.now();
  while (Date.now() - t < ms) { if (await fn()) { check(true, what); return; } await sleep(150); }
  check(false, `${what} (${ms / 1000} s)`);
}
const server = await startServer({ port, teacherPin: pin, classFile: file, log: () => undefined });
const hall = () => server.hub.current as unknown as Hall;
/** as if that room had just solved it: the same path as a real answer */
const find = (team: number, from: string) => (hall() as unknown as { found(t: number, f: string, at: number): void }).found(team, from, Date.now());

const errors: string[] = [];
let browser: Browser | undefined;
const shot = async (p: Page, name: string) => { await p.screenshot({ path: join(out, `${name}.png`) }); };
const text = (p: Page, sel: string) => p.locator(sel).first().textContent().catch(() => '');
async function open(w: number, h: number, query = '', touch = false): Promise<Page> {
  const ctx = await browser!.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1 });
  await ctx.addInitScript(u => { localStorage.setItem('sehwa.serverUrl', u); }, `ws://localhost:${port}`);
  ctx.setDefaultTimeout(8000);
  const p = await ctx.newPage();
  p.on('pageerror', e => errors.push(String(e)));
  p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await p.goto(args.base + query, { waitUntil: 'load' });
  return p;
}
async function student(name: string, w: number, h: number, shut = false): Promise<Page> {
  const p = await open(w, h, '?debug=1&quality=low', true);
  await p.fill('[name=nickname]', name);
  await p.locator('.gate button.key').first().click();
  if (!shut) await p.waitForSelector('.wait2d');
  return p;
}
class Bot {
  ws = new WebSocket(`ws://localhost:${port}`); id = 0; phase = '';
  ready: Promise<void>;
  constructor(name: string) {
    this.ready = new Promise(r => {
      this.ws.on('open', () => this.send({ t: 'hello', role: 'student', name }));
      this.ws.on('message', d => { const m = JSON.parse(d.toString()) as S2C; if (m.t === 'welcome') { this.id = m.you; this.phase = m.phase; r(); } if (m.t === 'phase') this.phase = m.phase; });
    });
  }
  send(m: C2S) { this.ws.send(JSON.stringify(m)); }
}
const makeRoom = async (p: Page, name: string) => { await p.locator('.wait2d [data-make]').click(); await p.fill('#room-name', name); await p.locator('.room-form .key').click(); await p.locator('.wait2d .board > [aria-pressed="true"]').waitFor(); await mirror(p); };
/** the mirror opens by itself for whoever has just got a room */
const mirror = async (p: Page) => { const ok = p.locator('button', { hasText: '다 됐어요' }).first(); await ok.waitFor({ timeout: 2500 }).then(() => ok.click(), () => undefined); };

try {
  browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--mute-audio'] });
  // ---------- the desk and the front screen ----------
  const desk = await open(1366, 820, '?teacher=1');
  await desk.fill('[name=pin]', pin); await desk.locator('.gate button.key').first().click(); await desk.waitForSelector('.desk.free');
  await sleep(600); await shot(desk, '01-desk-empty');
  await desk.setViewportSize({ width: 1366, height: 820 });
  const [front] = await Promise.all([desk.context().waitForEvent('page'), desk.locator('.screen').click()]);
  await front.setViewportSize({ width: 1920, height: 1080 });
  front.on('pageerror', e => errors.push(`front ${String(e)}`));
  await until('the front screen opens from the desk without a PIN', async () => await front.locator('.front').count() === 1);
  await sleep(5200); await shot(front, '02-front-empty');

  // ---------- students make rooms and start ----------
  // ---------- entering the desk opens nothing: the button does (T5-146) ----------
  check(hall().state === 'closed' && (await text(desk, 'header .stamp')) === '수업 닫힘', 'the class is closed until the teacher opens it');
  const A = await student('가온', 844, 390, true);
  await until('a student who comes early is told to wait', async () => (await A.locator('.gate').innerText()).includes('아직 열리지 않았어요'), 5000);
  await shot(A, '02b-phone-class-closed');
  await desk.locator('.open-class').click(); await sleep(250); await shot(desk, '02c-desk-open-ask'); await desk.locator('dialog .key:not(.ink)').last().click().catch(() => desk.keyboard.press('Escape')); await desk.locator('dialog').evaluate((d: HTMLDialogElement) => d.close());
  await openClass(desk);
  await until('and comes in by itself when it opens', async () => await A.locator('.wait2d').count() === 1, 9000);
  await sleep(300); await shot(desk, '02d-desk-opened');
  await sleep(700); await shot(A, '03-phone-no-rooms');
  await makeRoom(A, '별똥별 수비대');
  const B = await student('나래', 1180, 820);
  await until('the second student sees the first room and one place for a new one', async () => await B.locator('.wait2d .board > *').count() === 2);
  const bots = ['다솜', '라온', '마루', '바다', '사랑', '아라'].map(n => new Bot(n)); await Promise.all(bots.map(b => b.ready));
  const names = ['야자 지킴이', '교지편집부', '초코소라빵', '달빛'];
  for (const [i, n] of names.entries()) { bots[i]!.send({ t: 'makeTeam', name: n, level: i % 2 ? 'normal' : 'easy' }); await sleep(150); }
  bots[4]!.send({ t: 'team', team: 2 }); bots[5]!.send({ t: 'team', team: 1 });
  await sleep(500);
  bots[0]!.send({ t: 'go' }); bots[1]!.send({ t: 'go' });
  await sleep(900); await shot(A, '04-phone-waiting'); await shot(B, '05-tablet-choosing'); await shot(desk, '06-desk-rooms');
  await until('five rooms on the board, no fixed number', async () => await B.locator('.wait2d .board > .team-tag:not(.open-place)').count() === 5);
  await A.locator('.wait-go').click();
  await until('only my room starts', () => hall().games.has(1) && !hall().games.has(4) && hall().phase === 'lobby');
  await until('the day cut runs on the phone', async () => await A.locator('.wait2d').count() === 0 || await A.evaluate(() => !!document.querySelector('.cut, .daycut, .transition')), 9000);
  await until('the night opens on the phone', async () => A.evaluate(() => (window as unknown as { __sehwa?: { night: { active: boolean } } }).__sehwa?.night.active === true), 60000);
  await until('the desk shows that room playing, with its buttons', async () => { const r = desk.locator('.rm[data-team="1"]'); return (await r.innerText()).includes('하는 중') && await r.locator('.key', { hasText: '끝내기' }).count() === 1; }, 4000);
  await sleep(3000); await shot(A, '07-phone-night');
  // somebody comes while it runs
  await B.locator('.wait2d .board > [data-slot="1"]').click();
  await until('a latecomer is let into the running game', async () => B.evaluate(() => (window as unknown as { __sehwa?: { night: { active: boolean } } }).__sehwa?.night.active === true), 60000);
  await sleep(2500); await shot(B, '08-tablet-came-late');

  // ---------- finds ----------
  find(1, 'p-2f-tray'); await sleep(300); find(2, 'p-2f-tray'); find(2, 'p-4f-piano'); find(3, 'teacher:chem');
  await sleep(1200); await shot(front, '09-front-fresh'); await shot(desk, '10-desk-playing');
  await until('the front screen counts the class', async () => (await text(front, '.fs-night small'))?.includes('2') === true && (await text(front, '.fs-who small'))?.includes('1') === true);
  check(!/가온|나래|다솜/.test(await front.locator('.front').innerText()), 'no nickname on the front screen');

  // ---------- leaving, and the end of one room ----------
  await A.evaluate(() => document.querySelector<HTMLElement>('.look-btn, .ls-btn, [class*="look"] button')?.click());
  await sleep(400); await shot(A, '11-phone-look-bar');
  const quit = A.locator('button', { hasText: '방 나가기' }).first();
  if (await quit.count()) { await quit.click(); await sleep(400); await shot(A, '12-phone-quit-ask'); await A.locator('.quit-ask button', { hasText: '계속' }).click(); } else check(false, 'the way out of a game is there');
  await desk.locator('.rm[data-team="1"] .key', { hasText: '끝내기' }).click(); await sleep(300); await shot(desk, '13-desk-end-ask');
  await desk.locator('dialog .key.ink').click();
  await until('ending one room leaves the others playing', () => hall().games.get(2)?.phase === 'playing' && hall().games.get(1)?.phase !== 'playing');
  await sleep(2500); await shot(A, '14-phone-result');
  await B.reload();
  await until('a tablet reloaded on the results is back in its room, waiting', async () => await B.locator('.wait2d .board > [aria-pressed="true"]').count() === 1 && await B.locator('.wait2d button', { hasText: '방에서 나오기' }).isVisible(), 15000);
  await until('the skip button comes', async () => await A.locator('button', { hasText: '건너뛰기' }).count() > 0, 40000);
  await A.locator('button', { hasText: '건너뛰기' }).first().click({ timeout: 5000 }).catch(() => check(false, 'skip can be pressed'));
  await until('one more game and the rooms are offered', async () => await A.locator('button', { hasText: '한 판 더' }).count() > 0, 20000);
  await sleep(2600); await shot(A, '15-phone-again');
  await A.locator('button', { hasText: '한 판 더' }).first().click();
  await until('back in the same room, waiting', async () => await A.locator('.wait2d .board > [aria-pressed="true"]').count() === 1, 12000);
  await sleep(600); await shot(A, '16-phone-same-room');
  check((await text(A, '.wait2d .board > [aria-pressed="true"]'))?.includes('별똥별') === true, 'the room kept its name');

  // ---------- the class's name, holding, finishing ----------
  await desk.locator('.class-name').click(); await desk.fill('#class-name', '2학년 3반'); await sleep(200); await shot(desk, '17-desk-class'); await desk.locator('.class-form .key').click();
  await until('the class has its name', async () => (await text(front, '.front header p'))?.startsWith('2학년 3반') === true);
  await desk.locator('.hold').click(); await sleep(500); await shot(A, '18-phone-held');
  check(!await A.locator('.wait-go').isVisible(), 'nobody can start while it is held');
  await desk.locator('.hold').click();
  for (const [t, f] of [[1, 'p-3f-switch'], [2, 'p-4f-hall'], [4, 'p-2f-keybox'], [2, 'answer'], [5, 'teacher:geo']] as const) { find(t, f); await sleep(100); }
  await sleep(8000); await shot(front, '19-front-class');
  await desk.locator('.finish').click(); await sleep(300); await desk.locator('dialog .key.ink').click();
  await until('finishing ends every game', () => [...hall().games.values()].every(g => g.phase === 'ended'));
  await sleep(2600); await shot(front, '20-front-done'); await shot(A, '21-phone-done'); await shot(desk, '22-desk-done');

  check((await text(desk, 'header .stamp')) === '수업 닫힘' && await desk.locator('.open-class').isVisible(), 'closed again: the desk offers to open it');

  // ---------- the next class, and this one again ----------
  await desk.locator('.finish').click(); await sleep(300); await shot(desk, '23-desk-next'); await desk.locator('.class-form .key').click();
  await until('students are back at the form with a line that says why', async () => await A.locator('.gate').count() === 1 && !!(await text(A, '.gate p[role=alert]')), 10000);
  await shot(A, '24-phone-over');
  await until('the desk and the front screen moved on, empty', async () => await desk.locator('.rm').count() === 0 && (await text(front, '.fs-night small'))?.trim().endsWith('0') === true, 10000);
  await desk.locator('.class-name').click(); await desk.locator('.class-form .names .lv', { hasText: '2학년 3반' }).click(); await desk.locator('.class-form .key').click();
  await until('the finds of last time are back', async () => /[5-8]$/.test((await text(front, '.fs-night small'))?.trim() ?? ''), 8000);
  await sleep(700); await shot(front, '25-front-next-time'); await shot(desk, '26-desk-next-time');
  const C = await student('하늘', 844, 390); await sleep(900); await shot(C, '27-phone-resting-rooms');
  const seen = errors.filter(e => !/favicon|\[vite\]/.test(e));
  check(seen.length === 0, `no page errors ${seen.slice(0, 5).join(' | ')}`);
} catch (e) { bad++; console.log('FAIL stopped:', e instanceof Error ? e.message.split('\n').slice(0, 6).join('\n') : e); }
finally { await browser?.close(); await server.close(); rmSync(dir, { recursive: true, force: true }); writeFileSync(join(out, 'result.txt'), `${bad} failed\n`); }
console.log(bad ? `${bad} FAILED` : 'ALL PASS');
process.exit(bad ? 1 : 0);
