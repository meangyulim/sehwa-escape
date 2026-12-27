/* eslint-disable @typescript-eslint/no-explicit-any -- capture script pokes server internals and debug globals */
// T5-5a capture: two student tabs on a private in-process server. A (tint on) is caught; B stands next to A's seat in the
// waiting room and watches A rub with the wet tissue (hand up, tint fading) and let go (hand down, tint kept where it was).
//   npx tsx tools/wipe-remote-capture.ts [--out tools/out/t5-5a]   (own server port 8799 and own Vite port; touches neither 8787 nor 5173)
import { startAll } from './lib/desk.ts';
import { pickTeam } from './lib/pickTeam.ts';
import { randomBytes } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium, type Page } from 'playwright';
import { createServer } from 'vite';
import { STYLE_BIT, readWipe } from '@sehwa/shared/protocol';
import { roomCenter } from '../shared/layout.ts';
import { createChaser } from '../server/src/chaser.ts';
import { startServer } from '../server/src/index.ts';
import { HOLD } from '../server/src/room.ts';

const root = resolve(import.meta.dirname, '..');
const arg = (name: string, def: string) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1]! : def; };
const out = resolve(process.cwd(), arg('out', join(root, 'tools', 'out', 't5-5a')));
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const pin = randomBytes(6).toString('hex');
mkdirSync(out, { recursive: true });

const srv = await startServer({ port: 8799, teacherPin: pin, log: () => {} });
const vite = await createServer({ root: join(root, 'client'), logLevel: 'silent', server: { host: '127.0.0.1', port: 5181, strictPort: false, hmr: false, watch: null } });
await vite.listen();
const addr = vite.httpServer!.address() as { port: number };
const base = `http://127.0.0.1:${addr.port}/`;
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--hide-scrollbars'] });
const errors: string[] = [];
try {
  const tab = async (q: string) => {
    const p = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
    p.on('pageerror', e => errors.push(String(e)));
    await p.route('**/config.json*', r => r.fulfill({ json: { serverUrl: 'ws://127.0.0.1:8799' } }));
    await p.goto(base + q);
    return p;
  };
  const teacher = await tab('?teacher=1');
  await teacher.fill('[name=pin]', pin);
  await teacher.click('form .key');
  await teacher.waitForSelector('.desk');
  const enter = async (name: string) => {
    const p = await tab('?mode=lobby&debug=1');
    await p.fill('[name=nickname]', name);
    await p.click('form .key');
    await p.waitForSelector('.wait2d');
    await pickTeam(p, 1);
    return p;
  };
  const A = await enter('A'), B = await enter('B');
  await sleep(500);
  await startAll(teacher);
  const active = (p: Page) => p.evaluate(() => (window as any).__sehwa?.night?.active === true);
  for (let i = 0; i < 240 && !((await active(A)) && (await active(B))); i++) await sleep(250);
  await sleep(2000);

  const room = [...srv.hub.rooms.values()][0] as any;
  const players = [...room.players.values()] as any[];
  const pa = players.find(p => p.name === 'A'), pb = players.find(p => p.name === 'B');
  room.chasers.set(0, createChaser('B1', { x: 60, z: 0 }, 1, 0));   // keep the chaser out of the shot
  pa.style = STYLE_BIT.TINT; room.rosterDue = true;
  await sleep(300);
  room.catchPlayer(pa, Date.now());
  room.chasers.set(0, createChaser('B1', { x: 60, z: 0 }, 1, 0));
  await sleep(500);
  // B stands 1.3 m from A's seat, toward the middle of the room, looking at A
  const c = roomCenter(HOLD), d = Math.hypot(c.x - pa.x, c.z - pa.z) || 1;
  const bx = pa.x + (c.x - pa.x) / d * 1.3, bz = pa.z + (c.z - pa.z) / d * 1.3;
  const yaw = Math.atan2(-(pa.x - bx), -(pa.z - bz));
  room.place(pb, { f: HOLD.floor, x: bx, z: bz, yaw }, 'spawn', Date.now());
  await sleep(600);    // T5-34: the server wipes by itself from the catch (tint 3 s -> earring 1 s), so B has to look right away
  await B.evaluate(() => { const d = (window as any).__sehwa; d.player.pitch = -0.35; });
  const seen = () => B.evaluate((id) => { const t = (window as any).__sehwa.remote.snapshot?.p.find((q: number[]) => q[0] === id); return t ? t[5] : null; }, pa.id);
  const log = async (tag: string) => console.log(tag, JSON.stringify({ code: await seen(), wipe: readWipe((await seen()) ?? 0), since: pa.wipeSince !== null, style: pa.style }));
  await log('before');
  await B.screenshot({ path: join(out, 'b-before.png') });

  // T5-34: no wipe button. The server wipes on its own from the moment of the catch (tint 3 s -> earring 1 s); B only watches.
  console.log('wipe button count on A (must be 0)', await A.locator('.sty-wipe').count());
  await sleep(700);
  await log('auto-1.3s');
  await B.screenshot({ path: join(out, 'b-holding.png') });
  await A.screenshot({ path: join(out, 'a-holding.png') });
  await sleep(3500);
  await log('after-auto');
  await B.screenshot({ path: join(out, 'b-released.png') });
  console.log('errors', JSON.stringify(errors));
} finally {
  await browser.close();
  await vite.close();
  await srv.close();
  process.exit(0);
}
