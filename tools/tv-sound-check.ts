// T5-145: what the classroom TV sounds like. The desk and the front screen are two windows of one computer: which of them sounds, the tune and the air while
// rooms play, and everything the followed student would hear (doors, shoes, heartbeat, the chase tune, the office), then silence again on the desk.
// It cannot listen: it reads which sounds the page started and which loops run. The server runs inside this tool with a random PIN.
// npx tsx tools/tv-sound-check.ts [--base http://localhost:5173/] [--out DIR] [--port 8795]
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { randomBytes } from 'node:crypto';
import { parseArgs } from 'node:util';
import { chromium, type Browser, type Page } from 'playwright';
import WebSocket from 'ws';
import type { C2S, S2C } from '@sehwa/shared/protocol';
import type { FloorId } from '@sehwa/shared/types';
import { startServer } from '../server/src/index.ts';
import type { Hall } from '../server/src/hall.ts';
import { createChaser } from '../server/src/chaser.ts';
import { openClass } from './lib/desk.ts';

const { values: args } = parseArgs({ options: { base: { type: 'string', default: 'http://localhost:5173/' }, out: { type: 'string', default: 'tools/out/tv-sound' }, port: { type: 'string', default: '8795' } } });
const out = resolve(args.out), port = Number(args.port), pin = randomBytes(5).toString('hex');
mkdirSync(out, { recursive: true });
const dir = mkdtempSync(join(tmpdir(), 'sehwa-tv-'));
const sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
let bad = 0;
const check = (ok: boolean, what: string) => { if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'} ${what}`); };
async function until(what: string, fn: () => boolean | Promise<boolean>, ms = 10000): Promise<boolean> {
  const t = Date.now();
  while (Date.now() - t < ms) { if (await fn()) { check(true, what); return true; } await sleep(120); }
  check(false, `${what} (${ms / 1000} s)`); return false;
}
const server = await startServer({ port, teacherPin: pin, classFile: join(dir, 'classes.json'), log: () => undefined });
const hall = () => server.hub.current as unknown as Hall;
const errors: string[] = [];

interface Heard { silent: boolean; on: boolean; loops: Record<string, string>; played: string[]; running: boolean }
type Win = { __heard?: string[]; __engine?: { silent: boolean; teacherOn: boolean; running_: boolean; running: Map<string, { spec: { name: string } }>; play(n: string, o?: object): unknown } };
/** the page's own engine, with a list of every sample that really started */
async function listen(p: Page): Promise<void> {
  await p.evaluate(async () => {
    const url = performance.getEntriesByType('resource').map(e => e.name).find(n => /\/src\/audio\/engine\.ts/.test(n))!;
    const w = window as unknown as Win, e = ((await import(url)) as { engine: NonNullable<Win['__engine']> }).engine, play = e.play.bind(e);
    w.__engine = e; w.__heard = [];
    e.play = (n, o) => { const v = play(n, o); if (v) w.__heard!.push(n); return v; };
  });
}
const heard = (p: Page): Promise<Heard> => p.evaluate(() => {
  const w = window as unknown as Win, e = w.__engine!;
  return { silent: e.silent, on: e.teacherOn, running: e.running_, loops: Object.fromEntries([...e.running].map(([k, r]) => [k, r.spec.name])), played: [...w.__heard!] };
});
const forget = (p: Page) => p.evaluate(() => { (window as unknown as Win).__heard!.length = 0; });

class Bot {
  ws = new WebSocket(`ws://localhost:${port}`); id = 0; phase = ''; at = { f: '1F' as FloorId, x: 0, z: 0 }; ready: Promise<void>;
  constructor(name: string) {
    this.ready = new Promise(r => {
      this.ws.on('open', () => this.send({ t: 'hello', role: 'student', name }));
      this.ws.on('message', d => { const m = JSON.parse(d.toString()) as S2C; if (m.t === 'welcome') { this.id = m.you; this.phase = m.phase; r(); } if (m.t === 'phase') this.phase = m.phase; });
    });
  }
  send(m: C2S) { this.ws.send(JSON.stringify(m)); }
}
type Play = { phase: string; players: Map<number, { f: FloorId; x: number; z: number; state: string; move: { x: number; z: number } }>; chasers: Map<number, ReturnType<typeof createChaser> & { t: number }>; noise(w: number, f: FloorId, at: { x: number; z: number }, kind: string): void };
const game = () => hall().games.get(1) as unknown as Play | undefined;
/** she starts her round this far from the student, looking at the student */
function chaserAt(d: number): void {
  const g = game()!, me = [...g.players.values()][0]!;
  for (const [team, c] of g.chasers) g.chasers.set(team, { ...createChaser(me.f, { x: me.x + d, z: me.z }, c.rng, Math.PI, 'PATROL', c.role, c.tune), t: c.t, floorSince: c.t, roam: c.roam } as never);
}

let browser: Browser | undefined, again = 0;
try {
  browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--mute-audio'] });
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 820 } });
  await ctx.addInitScript(u => { try { localStorage.setItem('sehwa.serverUrl', u); } catch { /* the empty page a new window starts on */ } }, `ws://localhost:${port}`);
  ctx.setDefaultTimeout(8000);
  ctx.on('page', p => { p.on('pageerror', e => errors.push(e.stack ?? String(e))); p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); });
  const desk = await ctx.newPage();
  await desk.goto(`${args.base}?teacher=1`, { waitUntil: 'load' });
  await desk.fill('[name=pin]', pin); await desk.locator('.gate button.key').first().click(); await desk.waitForSelector('.desk.free'); await openClass(desk);
  await listen(desk);
  const [front] = await Promise.all([ctx.waitForEvent('page'), desk.locator('.screen').click()]);
  await front.setViewportSize({ width: 1920, height: 1080 }); await front.waitForSelector('.front'); await listen(front);

  // ---------- nobody plays ----------
  check((await heard(desk)).silent, 'the desk is quiet until its speaker is switched on');
  await sleep(1300);
  check(await front.locator('.fs-tap').isVisible() === !(await heard(front)).running, 'the front screen asks for one press exactly while the browser holds the sound back');
  await front.screenshot({ path: join(out, '1-front-before-press.png') });
  await front.mouse.click(960, 700);
  await until('one press and the front screen sounds: the title tune', async () => { const h = await heard(front); return h.running && !h.silent && h.loops.music === 'bgm-title'; });
  await until('and the line that asked is gone', async () => !await front.locator('.fs-tap').isVisible(), 3000);

  // ---------- a room plays ----------
  const bot = new Bot('가온'); await bot.ready;
  bot.send({ t: 'makeTeam', name: '별똥별', level: 'normal' }); await sleep(300); bot.send({ t: 'go' }); await sleep(200); bot.send({ t: 'go' });
  await until('the room starts', () => !!game(), 8000);
  await until('the front screen plays the night: the air and the shared tune', async () => { const h = await heard(front); return h.loops.air === 'school' && /^bgm-night/.test(h.loops.music ?? ''); });
  check((await heard(front)).played.includes('bell'), 'a bell when a room starts');
  await until('the night begins', () => game()?.phase === 'playing', 30000);
  (hall() as unknown as { found(t: number, f: string, at: number): void }).found(1, 'p-2f-tray', Date.now());
  await until('a find is heard on the front screen', async () => (await heard(front)).played.includes('xylo'), 3000);

  // ---------- following the student ----------
  const me = () => [...game()!.players.values()][0]!;
  Object.assign(me(), { z: 0, anchor: null, move: { ...me().move, z: 0 } });      // the corridor: she can see along it
  chaserAt(60);
  await desk.bringToFront(); await desk.locator('.rm-who button', { hasText: '가온' }).click();
  await until('the desk follows the student', async () => desk.evaluate(() => !!document.querySelector('.live .tag, .watch.live, .live')), 40000);
  await until('now the desk sounds, by itself', async () => { const h = await heard(desk); return !h.silent && h.on && /^bgm-night/.test(h.loops.music ?? '') && h.loops.wind === 'wind'; }, 5000);
  await until('and the front screen keeps quiet: one computer, one voice', async () => (await heard(front)).silent, 4000);
  await sleep(1500); await forget(desk);
  const at = me(); game()!.noise(1, at.f, { x: at.x + 2, z: at.z }, 'door');
  await until('a door beside the student is heard', async () => (await heard(desk)).played.includes('slide'), 3000);
  // the student walks up and down
  let x = at.x, way = 1; const start = at.x, floor = at.f, z = at.z;
  const walk = setInterval(() => { x += .12 * way; if (Math.abs(x - start) > 1.2) way = -way; bot.send({ t: 'pose', f: floor, x, z, yaw: way > 0 ? -Math.PI / 2 : Math.PI / 2, run: 0, crouch: 0 }); }, 66);
  await until("the student's own steps are heard", async () => (await heard(desk)).played.some(n => n.startsWith('step')), 6000);
  clearInterval(walk);
  await desk.screenshot({ path: join(out, '2-desk-follows.png') });
  await desk.locator('.snd-btn').click(); await sleep(300);
  check((await heard(desk)).silent && (await heard(front)).silent, 'the button switches it off, and the front screen does not take over'); await desk.locator('.snd-btn').click(); await sleep(300);
  check(!(await heard(desk)).silent, 'and on again');

  // ---------- she comes ----------
  await forget(desk); chaserAt(7);
  await until('the chase tune while she runs after the student', async () => { chaserAtIfLost(); return (await heard(desk)).loops.chase === 'bgm-chase'; }, 15000);
  await until('the heartbeat', async () => (await heard(desk)).played.includes('heart-beat'), 5000);
  await until('her shoes', async () => (await heard(desk)).played.some(n => n.startsWith('heel')), 5000);
  await until('caught: the office, its kettle and its tune', async () => { chaserAtIfLost(); const h = await heard(desk); return h.loops.kettle === 'kettle' && h.loops.music === 'bgm-office' && !h.loops.chase; }, 30000);
  await desk.screenshot({ path: join(out, '3-desk-caught.png') });

  // ---------- pausing, and back to the desk ----------
  await desk.locator('.back').click();
  await until('back on the desk it is quiet again, without office or heartbeat', async () => { const h = await heard(desk); return h.silent && !h.loops.kettle && !h.loops.chase; }, 4000);
  await until('and the front screen sounds again', async () => !(await heard(front)).silent, 6000);
  await front.close();
  check(!errors.filter(e => !/favicon|\[vite\]/.test(e)).length, `no page errors ${errors.slice(0, 4).join(' | ')}`);
} catch (e) { bad++; console.log('FAIL stopped:', e instanceof Error ? e.message.split('\n').slice(0, 6).join('\n') : e); }
finally { await browser?.close(); await server.close(); rmSync(dir, { recursive: true, force: true }); }
console.log(bad ? `${bad} FAILED` : 'ALL PASS');
process.exit(bad ? 1 : 0);


/** she lost sight of the student (a wall, a turn): put her back near, not more often than every four seconds */
function chaserAtIfLost(): void {
  const c = [...game()!.chasers.values()][0]! as unknown as { mode?: string; state?: string }, now = Date.now();
  if (JSON.stringify(c).includes('"CHASE"') || now - again < 4000 || [...game()!.players.values()][0]!.state === 'caught') return;
  again = now; chaserAt(7);
}
