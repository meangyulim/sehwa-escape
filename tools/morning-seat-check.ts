// T4-6 ②: the morning cut on the real server, one tab per student, at the seats the lobby flow assigned.
//   npx tsx tools/morning-seat-check.ts [--students 4] [--out tools/out/morning-seat]
// Starts its own game server on PORT 8799 (never 8787) with a random teacher PIN and its own Vite; both are stopped at the end (own PIDs only).
// Teacher = a plain ws client (hello + setTeam-free start). Students pick team cards in the real UI. The teacher ends the night
// (admin end -> timeout ending -> checklist -> epilogue -> morning), which is the same morning cut as after an escape.
import { pickTeam } from './lib/pickTeam.ts';
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { connect } from 'node:net';
import { resolve, join } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium, type Page } from 'playwright';
import { createServer, type ViteDevServer } from 'vite';
import WebSocket from 'ws';
import { classroomSeats } from '@sehwa/shared/layout';
import type { S2C } from '@sehwa/shared/protocol';
import { LAYOUT } from '../server/src/data.ts';

const root = resolve(import.meta.dirname, '..');
const { values: args } = parseArgs({ options: { students: { type: 'string', default: '4' }, out: { type: 'string' } } });
const n = Math.min(6, Math.max(2, Number(args.students)));
const out = resolve(args.out ?? join(root, 'tools', 'out', 'morning-seat'));
const PORT = 8799;
const pin = String(100000 + (randomBytes(3).readUIntBE(0, 3) % 900000));
const serverUrl = `ws://127.0.0.1:${PORT}`;
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const results: string[] = [];
const check = (ok: boolean, what: string) => { const l = `${ok ? 'PASS' : 'FAIL'} ${what}`; results.push(l); console.log(l); };
const portUp = (port: number) => new Promise<boolean>(res => { const s = connect(port, '127.0.0.1').once('connect', () => { s.destroy(); res(true); }).once('error', () => res(false)); });
async function until(what: string, fn: () => Promise<boolean>, ms: number) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { if (await fn()) return true; await sleep(300); }
  console.log(`timeout: ${what}`); return false;
}
const kill = (p?: ChildProcess) => { if (p?.pid !== undefined) spawnSync('taskkill', ['/pid', String(p.pid), '/T', '/F'], { stdio: 'ignore' }); };

type Dbg = { night: { active: boolean }; player: { floorId: string; pos: { x: number; z: number } }; morning: { active: boolean } };
const dbg = <T>(p: Page, f: (d: Dbg) => T) => p.evaluate(`(${f.toString()})(window.__sehwa)`) as Promise<T>;

mkdirSync(out, { recursive: true });
if (await portUp(PORT)) throw Error(`port ${PORT} already in use`);
let game: ChildProcess | undefined, vite: ViteDevServer | undefined, ws: WebSocket | undefined;
let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
const errors: Record<string, string[]> = {};
try {
  game = spawn(process.execPath, [...process.execArgv, 'server/src/index.ts'], { cwd: root, stdio: 'ignore', env: { ...process.env, PORT: String(PORT), TEACHER_PIN: pin } });
  for (let i = 0; i < 75 && !(await portUp(PORT)); i++) await sleep(200);
  if (!(await portUp(PORT))) throw Error('game server did not start');
  vite = await createServer({ root: join(root, 'client'), server: { host: '127.0.0.1', port: 5190, strictPort: false, hmr: false, watch: null } });
  await vite.listen();
  const addr = vite.httpServer!.address();
  if (!addr || typeof addr === 'string') throw Error('vite did not start');
  const base = `http://127.0.0.1:${addr.port}/`;

  // teacher (ws): only start and end
  ws = new WebSocket(serverUrl);
  await new Promise<void>((res, rej) => { ws!.once('open', () => res()); ws!.once('error', rej); });
  ws.send(JSON.stringify({ t: 'hello', room: '', name: '', role: 'teacher', pin }));
  const msgs: S2C[] = [];
  ws.on('message', d => msgs.push(JSON.parse(String(d)) as S2C));
  check(await until('teacher welcome', async () => msgs.some(m => m.t === 'welcome'), 5000), 'teacher joined the real server');
  const admin = (cmd: string) => ws!.send(JSON.stringify({ t: 'admin', cmd }));

  browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--hide-scrollbars'] });
  const names = Array.from({ length: n }, (_, i) => String.fromCharCode(65 + i));
  const tabs: Page[] = [];
  for (const name of names) {
    errors[name] = [];
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
    page.on('console', m => { if (m.type() === 'error') errors[name]!.push(m.text()); });
    page.on('pageerror', e => errors[name]!.push(String(e)));
    await page.route('**/config.json*', async route => {   // only this browser's config response
      const r = await route.fetch();
      await route.fulfill({ response: r, json: { ...await r.json(), serverUrl } });
    });
    await page.goto(`${base}?mode=lobby&debug=1`);
    await page.fill('[name=nickname]', name);
    await page.click('form .key');
    await page.waitForSelector('.wait2d');
    tabs.push(page);
  }
  await sleep(800);
  // two teams: first half team card 1, the rest card 2
  for (let i = 0; i < n; i++) { await pickTeam(tabs[i]!, i < n / 2 ? 1 : 2); await sleep(300); }
  admin('start');
  check(await until('night', async () => (await Promise.all(tabs.map(p => dbg(p, d => d?.night?.active === true)))).every(Boolean), 90000), `start -> day cut -> night on all ${n} tabs`);
  await sleep(1500);

  // seat assignment: where each student woke, and whether that is a chair of a classroom (what morning.ts needs)
  const seats: ({ f: string; x: number; z: number } | null)[] = [];
  for (const p of tabs) seats.push(await dbg(p, d => ({ f: d.player.floorId, x: d.player.pos.x, z: d.player.pos.z })));
  const f5 = LAYOUT.floors.find(f => f.id === '5F')!;
  const info = seats.map((s, i) => {
    if (!s) return `${names[i]}: no seat`;
    const room = f5.rooms.find(r => r.type === 'classroom' && s.x >= r.rect.x0 && s.x <= r.rect.x1 && s.z >= r.rect.z0 && s.z <= r.rect.z1);
    const chairs = room ? classroomSeats(room.rect) : [];
    const d = chairs.length ? Math.min(...chairs.map(c => Math.hypot(c.chair.x - s.x, c.chair.z - s.z))) : NaN;
    return `${names[i]}: ${s.f} ${room?.id ?? 'no-room'} (${s.x.toFixed(2)},${s.z.toFixed(2)}) nearest chair ${d.toFixed(2)}m`;
  });
  info.forEach(l => console.log(l));
  check(seats.every((s, i) => s && s.f === '5F' && !info[i]!.includes('no-room') && Number(info[i]!.match(/chair ([\d.]+)m/)![1]) < 0.8), 'every student woke in a 5F classroom within 0.8 m of a chair (own seat is used, not the fallback middle seat)');
  const rooms = new Set(info.map(l => l.split(' ')[2]));
  check(rooms.size >= 2, `two teams sit in different classrooms (${[...rooms].join(', ')})`);

  admin('end');
  const shot = async (i: number, tag: string) => tabs[i]!.screenshot({ path: join(out, `${names[i]}-${tag}.png`) });
  const reached = await until('morning on all tabs', async () => {
    const act = await Promise.all(tabs.map(p => dbg(p, d => d.morning.active)));
    return act.every(Boolean);
  }, 180000);
  // morning cut is 5 s: grab 1.8 s (the chaser arrives) and ~3.5 s (the bow) on every tab as fast as possible
  if (reached) await sleep(0);
  const t0 = Date.now();
  const hud: string[] = [];
  for (let i = 0; i < n; i++) {
    await shot(i, 'morning-a');
    const vis = await tabs[i]!.evaluate(() => {
      const out: string[] = [];
      for (const el of Array.from(document.body.querySelectorAll<HTMLElement>('*'))) {
        if (el.tagName === 'CANVAS' || el.tagName === 'SCRIPT' || el.tagName === 'STYLE') continue;
        const cs = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) < 0.05 || r.width < 4 || r.height < 4) continue;
        if (el.children.length && !el.textContent?.trim() && !cs.backgroundImage.includes('url') && cs.backgroundColor === 'rgba(0, 0, 0, 0)') continue;
        out.push(`${el.tagName.toLowerCase()}.${el.className?.toString().split(' ').join('.')} ${Math.round(r.width)}x${Math.round(r.height)} op${cs.opacity}`);
      }
      return out;
    });
    hud.push(`${names[i]}: ${vis.slice(0, 25).join(' | ')}`);
  }
  console.log(`captured in ${Date.now() - t0} ms`);
  check(reached, 'morning cut reached on every tab (timeout ending -> checklist -> epilogue -> morning)');
  hud.forEach(l => console.log('visible DOM: ' + l));
  writeFileSync(join(out, 'visible-dom.txt'), hud.join('\n'));
  for (let i = 0; i < n; i++) await shot(i, 'morning-b');
  check(Object.values(errors).every(e => e.length === 0), `console errors: ${JSON.stringify(Object.fromEntries(Object.entries(errors).filter(([, e]) => e.length)))}`);
  writeFileSync(join(out, 'result.txt'), [...info, ...results].join('\n'));
} finally {
  await browser?.close().catch(() => undefined);
  ws?.close();
  await vite?.close();
  kill(game);
}
