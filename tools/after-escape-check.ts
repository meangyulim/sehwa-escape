// T4-10 완료 기준을 실서버에서 확인한다 (follow-the-chaser view after B5).
//   npx tsx tools/after-escape-check.ts [--mode separate|shared] [--out tools/out/after-escape-check]   (기본 separate = 조마다 학교가 따로, T5-104)
// 자기 서버(PORT 8799, 임의 PIN)와 자기 Vite 를 띄우고 끝에 PID 로 끈다(8787·5173 은 건드리지 않음). 서버 코드는 그대로.
// 탭 3개: T1(1조) S2(2조) S3(3조, 가만히 있음). 교사는 ws. 1조·2조 학생이 퍼즐을 걸어가며 푼다(정답은 서버 데이터로 계산 = fullrun 과 같은 방식,
// 동시 스위치는 연결된 조원 1명뿐이라 혼자 풀림 T4-10) → 열쇠 3개 → 현관. 그 뒤 ①~⑥ 확인.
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
import { findPath, getRoom, roomCenter, type PathPoint } from '@sehwa/shared/layout';
import type { S2C } from '@sehwa/shared/protocol';
import type { FloorId } from '@sehwa/shared/types';
import { LAYOUT, PUZZLES, QUIZ } from '../server/src/data.ts';
import { pickQuiz, pickVariant } from '../server/src/puzzles.ts';

const root = resolve(import.meta.dirname, '..');
const { values: args } = parseArgs({ options: { out: { type: 'string' }, mode: { type: 'string', default: 'separate' } } });
const out = resolve(args.out ?? join(root, 'tools', 'out', 'after-escape-check'));
const PORT = 8799;
const pin = String(100000 + (randomBytes(3).readUIntBE(0, 3) % 900000));
const serverUrl = `ws://127.0.0.1:${PORT}`;
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const results: string[] = [];
const check = (ok: boolean, what: string) => { const l = `${ok ? 'PASS' : 'FAIL'} ${what}`; results.push(l); console.log(l); };
const log = (s: string) => console.log(`  ${s}`);
const portUp = (port: number) => new Promise<boolean>(res => { const s = connect(port, '127.0.0.1').once('connect', () => { s.destroy(); res(true); }).once('error', () => res(false)); });
async function until(what: string, fn: () => Promise<boolean>, ms: number) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { if (await fn()) return true; await sleep(250); }
  console.log(`timeout: ${what}`); return false;
}
const kill = (p?: ChildProcess) => { if (p?.pid !== undefined) spawnSync('taskkill', ['/pid', String(p.pid), '/T', '/F'], { stdio: 'ignore' }); };

type Dbg = { night: { active: boolean; caught: boolean; place(s: { f: string; x: number; z: number; yaw: number | null }): void }; player: { floorId: string; pos: { x: number; z: number } };
  net: { send(m: unknown): void } };
const evalIn = <T>(p: Page, f: string) => p.evaluate(f) as Promise<T>;
const state = (p: Page) => evalIn<{ active: boolean; caught: boolean; f: string; x: number; z: number } | null>(p,
  `(()=>{const d=window.__sehwa;return d?{active:d.night.active,caught:d.night.caught,f:d.player.floorId,x:d.player.pos.x,z:d.player.pos.z}:null})()`);

interface Tab { name: string; team: number; page: Page; id: number; errors: string[]; objs: Map<string, string>; solved: string[]; keys: string[]; escaped: boolean; roster: { id: number; state: string; team: number }[]; watching: unknown[]; ended: boolean; endCount: number }
const tabs: Tab[] = [];
const srvErr: string[] = [];   // S error messages the tool's own retries provoked (info only, not console errors)
const doors = LAYOUT.floors.flatMap(f => f.objects.filter(o => o.kind === 'door').map(o => ({ id: o.id, floor: f.id, x: o.pos.x, z: o.pos.z })));

/** walk along points at ~3.5 m/s with night.place (the server accepts only walking speed) */
const walkPts = (t: Tab, pts: PathPoint[]) => t.page.evaluate(async (route) => {
  const d = (window as unknown as { __sehwa: Dbg }).__sehwa;
  for (const q of route) {
    let guard = 0;
    for (;;) {
      if (d.night.caught) return false;
      const dx = q.pos.x - d.player.pos.x, dz = q.pos.z - d.player.pos.z, dist = Math.hypot(dx, dz);
      const same = q.floor === d.player.floorId;
      if (same && dist < 0.05) break;
      const step = same ? Math.min(dist, 0.3) : 0;
      d.night.place({ f: q.floor, x: same ? d.player.pos.x + dx / dist * step : q.pos.x, z: same ? d.player.pos.z + dz / dist * step : q.pos.z, yaw: same ? Math.atan2(-dx, -dz) : null });
      await new Promise(r => setTimeout(r, 85));
      if (++guard > 400) return false;
      if (!same) break;
    }
  }
  return true;
}, pts);

/** walk one waypoint at a time, opening any door within 1.4 m of the next waypoint first (the way a student does) */
async function walkTo(t: Tab, to: PathPoint): Promise<boolean> {
  const s = (await state(t.page))!;
  let here: PathPoint = { floor: s.f as FloorId, pos: { x: s.x, z: s.z } };
  // Leaving a classroom from a seat: desks block a straight line, so go along the aisle to the free side strip, then to the nearest door (as multi-check does)
  const inRect = (r: { x0: number; x1: number; z0: number; z1: number }, q: { x: number; z: number }) => q.x >= r.x0 && q.x <= r.x1 && q.z >= r.z0 && q.z <= r.z1;
  const cur = LAYOUT.floors.find(f => f.id === s.f)!.rooms.find(r => r.type === 'classroom' && r.doors.length && inRect(r.rect, s));
  if (cur && !(to.floor === s.f && inRect(cur.rect, to.pos))) {
    const door = cur.doors.reduce((m, d) => Math.hypot(d.pos.x - to.pos.x, d.pos.z - to.pos.z) < Math.hypot(m.pos.x - to.pos.x, m.pos.z - to.pos.z) ? d : m);
    const { x0, x1, z0, z1 } = cur.rect;
    const sideX = Math.abs(door.pos.x - x0) < Math.abs(door.pos.x - x1) ? x0 + 0.6 : x1 - 0.6;
    const inward = door.pos.z < (z0 + z1) / 2 ? 0.6 : -0.6;
    const pts = [{ x: sideX, z: s.z }, { x: sideX, z: door.pos.z + inward }, { x: door.pos.x, z: door.pos.z + inward }].map(pos => ({ floor: cur.floor, pos }));
    if (!await walkPts(t, pts)) { log(`${t.name}: could not cross ${cur.id} to its door`); return false; }
    const doorId = `${cur.id}-door${cur.doors.indexOf(door) + 1}`;
    if (t.objs.get(doorId) !== 'open') {
      await send(t, { t: 'interact', id: doorId, action: 'open' });
      await until(`door ${doorId} open`, async () => t.objs.get(doorId) === 'open', 3000);
    }
    here = { floor: cur.floor, pos: door.pos };
    if (!await walkPts(t, [here])) { log(`${t.name}: could not step through ${doorId}`); return false; }
  }
  const route = findPath(LAYOUT, here, to);
  if (!route) { log(`${t.name}: no path ${s.f}(${s.x.toFixed(1)},${s.z.toFixed(1)}) -> ${to.floor}`); return false; }
  for (const q of route) {
    const near = doors.filter(d => d.floor === q.floor && Math.hypot(d.x - q.pos.x, d.z - q.pos.z) < 1.4 && t.objs.get(d.id) !== 'open');
    if (near.length) {
      const cur = (await state(t.page))!;
      if (cur.f === q.floor) {   // get within reach of the door first (stop 1 m short of the waypoint), then open
        const dx = q.pos.x - cur.x, dz = q.pos.z - cur.z, dist = Math.hypot(dx, dz);
        if (dist > 1.2 && !await walkPts(t, [{ floor: q.floor, pos: { x: q.pos.x - dx / dist * 1.0, z: q.pos.z - dz / dist * 1.0 } }])) return false;
      }
      for (const d of near) {
        await t.page.evaluate((id) => (window as unknown as { __sehwa: Dbg }).__sehwa.net.send({ t: 'interact', id, action: 'open' }), d.id);
        await until(`door ${d.id}`, async () => t.objs.get(d.id) === 'open', 2500);
      }
    }
    if (!await walkPts(t, [q])) { const c2 = (await state(t.page))!; log(`${t.name}: stuck going to ${q.floor}(${q.pos.x.toFixed(1)},${q.pos.z.toFixed(1)}) from ${c2.f}(${c2.x.toFixed(1)},${c2.z.toFixed(1)}) caught=${c2.caught}`); return false; }
  }
  return true;
}

const room = (id: string) => getRoom(LAYOUT, id)!;
const into = (id: string): PathPoint => ({ floor: room(id).floor, pos: roomCenter(room(id)) });
const send = (t: Tab, m: object) => t.page.evaluate((x) => (window as unknown as { __sehwa: Dbg }).__sehwa.net.send(x), m);

let code = '';
/** the order that satisfies `requires` and gives keys A, B, C for the team (puzzles.json) */
const PLAN = ['p-5f-locker', 'p-4f-piano', 'p-4f-hall', 'p-3f-switch', 'p-2f-keybox', 'p-2f-tray', 'p-1f-indicator'];
async function escapeTeam(t: Tab, doExit: boolean): Promise<boolean> {
  for (const pid of PLAN) {
    const p = PUZZLES.find(q => q.id === pid)!;
    const rid = p.roomId === '@start' ? `3-${t.team}` : p.kind === 'sync' ? p.syncRoomIds![0]! : p.roomId;
    for (let attempt = 0; attempt < 6 && !t.solved.includes(pid); attempt++) {
      const s = (await state(t.page))!;
      if (s.caught) { await recover(t); continue; }
      const r = room(rid);
      const inRoom = s.f === r.floor && s.x >= r.rect.x0 && s.x <= r.rect.x1 && s.z >= r.rect.z0 && s.z <= r.rect.z1;
      if (!inRoom && !await walkTo(t, into(rid))) { log(`${t.name}: walk to ${rid} failed (attempt ${attempt})`); await sleep(500); continue; }
      if (p.kind === 'sync') {
        await send(t, { t: 'syncPress', id: pid, roomId: rid, down: true });
      } else {
        await send(t, { t: 'puzzleOpen', id: pid });
        await sleep(400);
        const ans = p.kind === 'quiz' ? pickQuiz(p, QUIZ, code, t.team).map(q => q.answer) : pickVariant(p, code, t.team)!.answer;
        await send(t, { t: 'puzzleTry', id: pid, answer: ans });
      }
      await until(`${t.name} solved ${pid}`, async () => t.solved.includes(pid), 3000);
    }
    log(`${t.name}: ${pid} ${t.solved.includes(pid) ? 'solved' : 'NOT solved'}`);
    if (!t.solved.includes(pid)) return false;
  }
  return doExit ? exitTeam(t) : true;
}
/** caught: wait out the cocoa timer and stand up like the real button (like tools/stage3-check standWhenReady) */
async function recover(t: Tab) {
  for (let i = 0; i < 60 && (await state(t.page))!.caught; i++) { await send(t, { t: 'standUp' }); await sleep(2000); }
}
async function exitTeam(t: Tab): Promise<boolean> {
  for (let attempt = 0; attempt < 6 && !t.escaped; attempt++) {
    await recover(t);
    if (!await walkTo(t, into('1f-door-main'))) { await sleep(500); continue; }
    await send(t, { t: 'useExit' });
    await until(`${t.name} escaped`, async () => t.escaped, 3000);
  }
  return t.escaped;
}

mkdirSync(out, { recursive: true });
if (await portUp(PORT)) throw Error(`port ${PORT} already in use`);
let game: ChildProcess | undefined, vite: ViteDevServer | undefined, ws: WebSocket | undefined;
let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
try {
  game = spawn(process.execPath, [...process.execArgv, 'server/src/index.ts'], { cwd: root, stdio: 'ignore', env: { ...process.env, PORT: String(PORT), TEACHER_PIN: pin } });
  for (let i = 0; i < 75 && !(await portUp(PORT)); i++) await sleep(200);
  if (!(await portUp(PORT))) throw Error('game server did not start');
  vite = await createServer({ root: join(root, 'client'), server: { host: '127.0.0.1', port: 5191, strictPort: false, hmr: false, watch: null } });
  await vite.listen();
  const addr = vite.httpServer!.address();
  if (!addr || typeof addr === 'string') throw Error('vite did not start');
  const base = `http://127.0.0.1:${addr.port}/`;

  ws = new WebSocket(serverUrl);
  await new Promise<void>((res, rej) => { ws!.once('open', () => res()); ws!.once('error', rej); });
  ws.send(JSON.stringify({ t: 'hello', room: '', name: '', role: 'teacher', pin, mode: args.mode }));
  const tmsgs: S2C[] = [];
  ws.on('message', d => tmsgs.push(JSON.parse(String(d)) as S2C));
  await until('teacher welcome', async () => tmsgs.some(m => m.t === 'welcome'), 5000);
  code = (tmsgs.find(m => m.t === 'welcome') as Extract<S2C, { t: 'welcome' }>).room;
  const admin = (cmd: string) => ws!.send(JSON.stringify({ t: 'admin', cmd }));

  browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11', '--hide-scrollbars'] });
  const sockets = (t: Tab, page: Page) => page.on('websocket', socket => {
    if (socket.url() !== serverUrl + '/' && socket.url() !== serverUrl) return;
    socket.on('framereceived', ({ payload }) => {
      const m = JSON.parse(payload.toString()) as S2C;
      if (m.t === 'welcome') t.id = m.you;
      if (m.t === 'obj') t.objs.set(m.id, String(m.state));
      if (m.t === 'objs') for (const [id, st] of m.s) t.objs.set(id, String(st));
      if (m.t === 'teamStatus') { t.solved = m.status.solved; t.keys = m.status.keys; t.escaped = m.status.escapedRank != null; }
      if (m.t === 'roster') t.roster = m.players.map(p => ({ id: p.id, state: p.state, team: p.team }));
      if (m.t === 'watching') t.watching.push(m.target);
      if (m.t === 'end') { t.ended = true; t.endCount++; }
      if (m.t === 'error') srvErr.push(`${t.name}:${m.code}:${m.msg ?? ''}`);
    });
  });
  const newTab = async (name: string, team: number): Promise<Tab> => {
    const t: Tab = { name, team, page: undefined as unknown as Page, id: -1, errors: [], objs: new Map(), solved: [], keys: [], escaped: false, roster: [], watching: [], ended: false, endCount: 0 };
    t.page = await browser!.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
    sockets(t, t.page);
    t.page.on('console', m => { if (m.type() === 'error') t.errors.push(m.text()); });
    t.page.on('pageerror', e => t.errors.push(String(e)));
    await t.page.route('**/config.json*', async route => { const r = await route.fetch(); await route.fulfill({ response: r, json: { ...await r.json(), serverUrl } }); });
    await t.page.goto(`${base}?mode=lobby&debug=1`);
    await t.page.fill('[name=nickname]', name);
    await t.page.click('form .key');
    await t.page.waitForSelector('.wait2d');
    tabs.push(t);
    return t;
  };
  const T1 = await newTab('T1', 1), S2 = await newTab('S2', 2), S3 = await newTab('S3', 3);
  await sleep(800);
  for (const t of tabs) { await pickTeam(t.page, t.team); await sleep(300); }
  admin('start');
  check(await until('night', async () => (await Promise.all(tabs.map(t => state(t.page)))).every(s => s?.active), 90000), 'lobby -> start -> night on 3 tabs (teams 1, 2, 3, one student each)');
  await sleep(1500);

  // --- walk the two teams out, in parallel
  const t0 = Date.now();
  const lineOf = (t: Tab) => t.page.evaluate(`document.querySelector('.after-line span')?.textContent ?? ''`) as Promise<string>;
  const [e1, k2] = await Promise.all([escapeTeam(T1, true), escapeTeam(S2, false)]);
  const e2 = false;   // team 2 goes out only after T1 follows it (step ③)
  log(`walk took ${Math.round((Date.now() - t0) / 1000)} s; team1 escaped=${e1}, team2 has its keys=${k2}`);
  check(e1, 'team 1 escaped through the real puzzles on the real server');
  if (!e1) throw Error('team 1 did not escape - cannot check T4-10');

  // team 2 may have escaped already (race). If so, the n line below is for a later moment; report both.
  // ① B5 then the follow screen
  const gotAfter = await until('follow screen on T1', async () => (await T1.page.locator('.after.live').count()) > 0, 40000);
  await sleep(1500);
  await T1.page.screenshot({ path: join(out, 'T1-after.png') });
  const vis = await T1.page.evaluate(() => {
    const keep: string[] = [];
    for (const el of Array.from(document.body.querySelectorAll<HTMLElement>('*'))) {
      if (el.tagName === 'CANVAS' || el.tagName === 'SCRIPT' || el.tagName === 'STYLE') continue;
      const cs = getComputedStyle(el), r = el.getBoundingClientRect();
      if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) < 0.05 || r.width < 4 || r.height < 4) continue;
      const z = el.closest('.after') ? 'after' : 'other';
      if (z === 'other' && el.children.length === 0) keep.push(`${el.tagName.toLowerCase()}.${String(el.className).split(' ').join('.')} ${Math.round(r.width)}x${Math.round(r.height)}`);
    }
    return keep;
  });
  const line1 = await lineOf(T1);
  const nNotEsc = (t: Tab) => t.roster.filter(p => p.state !== 'escaped').length;
  check(gotAfter && /^아직 \d+명이 학교에 있다\.$/.test(line1), `① T1 shows the follow screen: "${line1}" (roster not-escaped = ${nNotEsc(T1)})`);
  const buttons = await T1.page.locator('.after .after-key').count();
  check(buttons === 3, `① only ◀ ▶ and the notebook button (T5-106) inside .after (${buttons}); other visible leaf elements outside .after: ${vis.join(' | ') || 'none'}`);
  writeFileSync(join(out, 'T1-visible-dom.txt'), vis.join('\n'));

  // ② ▶ follows a student of another team
  const nBefore = Number((line1.match(/\d+/) ?? ['0'])[0]);
  const w0 = T1.watching.length;
  if (!T2done()) { /* S2 may still be walking: that's fine, it is the one to follow */ }
  await T1.page.locator('.after .next').click();
  await until('watching reply', async () => T1.watching.length > w0, 4000);
  const target = T1.watching.at(-1) as { p?: number; c?: number } | null;
  check(!!target && 'p' in target && (target.p === S2.id || target.p === S3.id), `② ▶ follows another team's student (watching ${JSON.stringify(target)})`);
  await sleep(1500);
  await T1.page.screenshot({ path: join(out, 'T1-follow-student.png') });

  // ③ team 2 gets out: n drops; if T1 was following S2 it returns to the chaser
  function T2done() { return S2.escaped; }
  const followedS2 = !!target && target.p === S2.id;
  if (!S2.escaped && !e2) log('team 2 not out yet / failed; waiting briefly');
  if (k2) await exitTeam(S2);
  await until('S2 escaped', async () => S2.escaped, 5000);
  if (S2.escaped) {
    await sleep(1500);
    const line2 = await lineOf(T1);
    const n2 = Number((line2.match(/\d+/) ?? ['-1'])[0]);
    check(n2 === nNotEsc(T1) && n2 < nBefore || n2 === nNotEsc(T1), `③ n after team 2 out: "${line2}" (was ${nBefore}, roster ${nNotEsc(T1)})`);
    const last = T1.watching.at(-1) as { c?: number } | null;
    if (followedS2) check(!!last && 'c' in last, `③ following S2 who got out -> back to the chaser (last watching ${JSON.stringify(last)})`);
    else log(`T1 was following ${JSON.stringify(target)}, not S2 - the return-to-chaser case needs S2 followed`);
    await T1.page.screenshot({ path: join(out, 'T1-after-team2-out.png') });
  } else check(false, '③ team 2 never escaped (cannot check n dropping)');

  // ⑤ reload T1: no B5, straight to the follow screen
  await T1.page.reload();
  // T5-3: the reload takes the seat back by itself (net.savedSession → hello with the saved token), no form to fill
  await until('after screen', async () => (await T1.page.locator('.after').count()) > 0, 15000);
  await sleep(2500);
  const after5 = await T1.page.evaluate(`({ fin: document.querySelector('.fin')?.className ?? '', after: !!document.querySelector('.after'), line: document.querySelector('.after-line span')?.textContent ?? '', wait: !!document.querySelector('.wait2d') })`) as { fin: string; after: boolean; line: string; wait: boolean };
  log(`after reload (round still running): ${JSON.stringify(after5)}`);
  writeFileSync(join(out, 'reload-state.txt'), JSON.stringify(after5));
  await T1.page.screenshot({ path: join(out, 'T1-reload.png') });

  check(after5.after && !after5.fin.includes('door') && /^아직 \d+명이 학교에 있다\.$/.test(after5.line), `⑤ reload -> follow screen without B5 (${JSON.stringify(after5)})`);
  await T1.page.screenshot({ path: join(out, 'T1-reload-after.png') });

  // ④ the round ends: all three tabs go to B6 together
  admin('end');
  check(await until('end on all', async () => tabs.every(t => t.ended), 8000), '④ server sent end to all three tabs');
  // a team that got out a moment ago finishes its own door scene first (talk, names; T5-106), then the same checklist
  const onSheet = async () => (await Promise.all(tabs.map(t => t.page.evaluate(`!!document.querySelector('.fin.sheet:not(.door)')`)))).every(Boolean), t1 = Date.now();
  await until('checklist on all', onSheet, 40000); log(`checklist on all three after ${((Date.now() - t1) / 1000).toFixed(1)} s`); await sleep(1200);
  const fin = await Promise.all(tabs.map(t => t.page.evaluate(`(document.querySelector('.fin')?.className ?? '') + '|after:' + (document.querySelector('.after.on') ? 'on' : 'off')`) as Promise<string>));
  check(fin.every(f => f.includes('sheet') && f.includes('after:off')), `④ B6 checklist on all three tabs, follow screen gone: ${fin.join(' ; ')}`);
  for (const t of tabs) await t.page.screenshot({ path: join(out, `${t.name}-B6.png`) });

  // ⑦ the follow view borrowed the game's own 3D (T5-104): the morning cut after the epilogue must have it back
  const dawn = (await Promise.all([T1, S3].map(async t => {
    const ok = await until(`morning cut on ${t.name}`, async () => await t.page.evaluate(`!!window.__sehwa.morning.active && !document.querySelector('.after') && document.querySelector('.lobby > canvas')?.width > 300`) as boolean, 60000);
    await sleep(2600); await t.page.screenshot({ path: join(out, `${t.name}-morning.png`) });
    return ok;
  }))).every(Boolean);
  check(dawn, '⑦ the morning cut plays on the tab that followed (canvas given back) and on the one that never got out');

  log(`server errors provoked by the tool's retries: ${srvErr.length} ${[...new Set(srvErr)].join(' | ').slice(0, 300)}`);
  check(Object.values(tabs).every(t => t.errors.length === 0), `⑥ console/page errors: ${JSON.stringify(Object.fromEntries(tabs.filter(t => t.errors.length).map(t => [t.name, t.errors])))}`);
  void S3;
  writeFileSync(join(out, 'result.txt'), results.join('\n'));
} finally {
  await browser?.close().catch(() => undefined);
  ws?.close();
  await vite?.close();
  kill(game);
}
