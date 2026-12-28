// TEACHER_PIN is read only from the environment. Use --local for isolated server metrics.
// npx tsx tools/bots.ts --local --minutes 30 --start-after 180 --count 30
// Without --local: [--url ws://127.0.0.1:8787] [--room CODE] (existing room, no teacher).
// --mode free (T5-143, what a lesson is now): --rooms N rooms are made with '방 만들기' and each head starts its own, one every --stagger s; the rest join.
//   --cycle S = the teacher ends one running room every S seconds, and that room plays again. --rooms 30 with 30 bots = everybody alone. A front screen is connected too.
// P-26 flow (--mode separate, shared): bots pick a team card on the waiting screen (C team) -> teacher start -> 20s day cut (bots stay still, server ignores pose) -> night.
// A bot that joins after the night started is a late join (server auto-assigns the smallest team, welcome.late).
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { mkdirSync, appendFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { randomBytes } from 'node:crypto';
import WebSocket from 'ws';
import { CHASER, DIFFICULTIES, NET, PLAYER, RULES, WORLD } from '@sehwa/shared/constants';
import { annexEdge, buildLayout, findPath, floorExtent, getRoom, roomCenter, type PathPoint } from '@sehwa/shared/layout';
import { STATE_CODE, type C2S, type S2C } from '@sehwa/shared/protocol';
import type { BuildingDef, FloorId, ObjState, Vec2 } from '@sehwa/shared/types';
import building from '../data/building.json' with { type: 'json' };
import lines from '../data/lines.json' with { type: 'json' };
import { writeLoadReport } from './multi-report.ts';

const { values: args } = parseArgs({ options: {
  local: { type: 'boolean' }, url: { type: 'string' }, room: { type: 'string' },
  count: { type: 'string' }, minutes: { type: 'string' }, 'start-after': { type: 'string' }, out: { type: 'string' },
  mode: { type: 'string', default: 'free' },     // free = rooms start and end by themselves (T5-143). separate = a school per team, all together. shared = one school for all
  rooms: { type: 'string', default: '6' }, stagger: { type: 'string', default: '2' }, cycle: { type: 'string', default: '0' },
} });
const port = Number(process.env.PORT ?? NET.PORT);
const url = args.url ?? `ws://127.0.0.1:${port}`;
const count = Number(args.count ?? 30);
const duration = Number(args.minutes ?? (args.local ? 30 : 10)) * 60000;
const free = args.mode === 'free' && !args.room, roomCount = Math.min(count, Number(args.rooms)), stagger = Number(args.stagger) * 1000, cycle = Number(args.cycle) * 1000;
const startAfter = Number(args['start-after'] ?? Math.max(60, duration / 1000 - RULES.GAME_MIN * 60)) * 1000;
// --local starts its own throwaway server: use a random pin for it (never a fixed default). Otherwise the pin comes from the environment.
const pin = args.local ? randomBytes(6).toString('hex') : process.env.TEACHER_PIN;
if (!args.room && !pin) throw Error('Set TEACHER_PIN in the environment');
if (args.local && (args.url || args.room)) throw Error('--local creates its own room and server');
if (!Number.isInteger(count) || count < 1 || count > RULES.MAX_PLAYERS ||
    !Number.isFinite(duration) || duration <= 0 || !Number.isFinite(startAfter) || startAfter < 0) throw Error('Invalid load parameters');

const def = building as unknown as BuildingDef;
const layout = buildLayout(def);
const floors = new Map(layout.floors.map(f => [f.id, f]));
const hold = getRoom(layout, def.holdRoomId)!;
const rnd = (min: number, max: number) => min + Math.random() * (max - min);
const send = (ws: WebSocket, m: C2S) => { if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(m)); };
const stats = {
  welcome: 0, teamed: 0, intro: 0, picks: 0, full: 0, hideTaken: 0, night: 0, snap: 0, correct: 0, obj: 0, noise: 0, hidden: 0,
  rounds: 0, news: 0, caught: 0, rescued: 0, stood: 0, closed: 0, reconnected: 0, errors: {} as Record<string, number>,
};
const HIDE_TAKEN = (lines.ui as { hideFull?: string }).hideFull;  // server HIDE_FULL text (data/lines.json ui.hideFull)
const errorMsgs = new Set<string>();  // first texts of server errors, printed at the end to tell a P-26 flow error from a night race
const error = (code: string) => { stats.errors[code] = (stats.errors[code] ?? 0) + 1; };
const out = resolve(args.out ?? 'tools/out/multi');
const log = resolve(out, 'samples.jsonl');
let stopping = false;
let t0 = performance.now();
function record(data: object) {
  const row = JSON.stringify({ elapsed: Math.round((performance.now() - t0) / 1000), ...data, ...stats });
  if (args.local) appendFileSync(log, row + '\n');
  console.log(row);
}

async function startServer() {
  mkdirSync(out, { recursive: true });
  writeFileSync(log, '');
  const child = spawn(process.execPath, [...process.execArgv, 'server/src/index.ts'], {
    cwd: resolve(import.meta.dirname, '..'), env: { ...process.env, PORT: String(port), TEACHER_PIN: pin }, stdio: ['ignore', 'pipe', 'inherit'],
  });
  process.once('exit', () => child.kill());
  await new Promise<void>((ready, reject) => {
    child.on('error', reject);
    child.once('exit', () => {
      if (!stopping) { console.error('Server exited unexpectedly'); process.exit(1); }
    });
    createInterface({ input: child.stdout }).on('line', line => {
      if (line.startsWith('listening ')) ready();
      else if (line.startsWith('{')) {
        const sample = JSON.parse(line);
        if (sample.stats) record({ server: sample });
      }
    });
  });
}

// Reuse the issued token on transport failures. Never retry an intentional server close.
function connect(hello: Extract<C2S, { t: 'hello' }>, receive: (m: S2C, ws: WebSocket) => void) {
  let token: string | undefined;
  let retries = 0;
  const open = () => {
    if (stopping) return;
    const ws = new WebSocket(url);
    ws.on('open', () => send(ws, token ? { ...hello, token, pin: undefined } : hello));
    ws.on('message', data => {
      const m = JSON.parse(data.toString()) as S2C;
      if (m.t === 'welcome') {
        if (token) stats.reconnected++;
        token = m.token;
        hello.room = m.room;
        retries = 0;
      }
      if (m.t === 'error') { if (m.code === 'full') stats.full++; else if (m.code === 'notAllowed' && m.msg === HIDE_TAKEN) stats.hideTaken++;  // normal game reply: the hiding spot is taken
    else { error(m.code); errorMsgs.add(`${m.code}: ${m.msg}`); } }  // full = a team card was full when picked (expected while the room fills, the bot picks again)
      receive(m, ws);
    });
    ws.on('error', () => error('transport'));
    ws.on('close', code => {
      if (stopping) return;
      stats.closed++;
      if (code < 4000 && retries++ < 5) setTimeout(open, 500 * retries);
      else { error('disconnected'); process.exitCode = 1; }
    });
  };
  open();
}

const claims = new Map<number, number>();
const hidden = new Set<number>();
const doorsUsed = new Map<string, number>();
type Step = PathPoint & { then?: () => void };
class Bot {
  ws?: WebSocket;
  id = 0;
  f: FloorId = '3F';
  x = 0; z = 0; yaw = 0; run = false;
  plan: Step[] = [];
  phase = 'lobby';
  team = 0;
  objs = new Map<string, ObjState>();
  selfRelease = false;
  chaser: Extract<S2C, { t: 'snap' }>['c'] = null;
  releaseAt = 0;
  waitingUntil = 0;
  hiding = false;
  target = 0;
  started = false;
  leads = false;      // makes a room and starts it (free)
  teams: number = RULES.MAX_TEAMS;
  pickTimer?: ReturnType<typeof setTimeout>;
  constructor(readonly i: number, room: string) {
    this.leads = free && i < roomCount;
    connect({ t: 'hello', room: free ? '' : room, name: `봇${i}`, role: 'student' }, (m, ws) => {
      if (m.t === 'welcome') this.ws = ws;
      this.onMsg(m);
    });
  }
  /** Waiting screen: press a team card. A full card (error full, counted in stats.full) is retried on the next team. */
  pickTeam(delay: number, attempt = 0) {
    clearTimeout(this.pickTimer);
    this.pickTimer = setTimeout(() => {
      if (stopping || this.phase !== 'lobby' || !this.ws) return;
      const team = free ? (this.i + attempt) % roomCount + 1 : (this.i + attempt) % this.teams + 1;
      if (this.leads) { stats.picks++; send(this.ws, { t: 'makeTeam', name: `방${this.i + 1}`, level: DIFFICULTIES[this.i % 4]! }); return; }
      stats.picks++;
      send(this.ws, { t: 'team', team });
      // The roster echo sets this.team; if it did not arrive (full card) press the next card.
      this.pickTimer = setTimeout(() => { if (!this.team && this.phase === 'lobby') this.pickTeam(0, attempt + 1); }, 1500);
    }, delay);
  }
  go() { if (this.ws && this.phase === 'lobby' && !stopping) send(this.ws, { t: 'go' }); }
  reset() {
    if (this.target) claims.delete(this.target);
    this.target = this.waitingUntil = 0;
    this.hiding = false;
    this.plan = [];
    this.chaser = null;
  }
  onMsg(m: S2C) {
    switch (m.t) {
      case 'welcome':
        if (!this.id) stats.welcome++;
        this.id = m.you;
        this.teams = m.teams;
        this.phase = m.phase;
        this.team = m.players.find(p => p.id === this.id)?.team ?? 0;
        if (m.pos && m.phase !== 'lobby') Object.assign(this, m.pos);  // lobby pos is only a placeholder (T3-20)
        this.reset();
        if (m.phase === 'lobby' && !this.team) this.pickTeam(free ? (this.leads ? this.i * 60 : 4000 + Math.random() * 1500) : 300 + Math.random() * 2500);
        if (m.phase === 'lobby' && this.started && this.leads) setTimeout(() => this.go(), 6000);      // one more game, when my friends are back too
        break;
      case 'roster':
        this.team = m.players.find(p => p.id === this.id)?.team ?? 0;
        break;
      case 'setup': this.teams = m.teams; if (this.team > m.teams) this.team = 0; break;
      case 'intro': stats.intro++; break;
      case 'snap': stats.snap++; this.chaser = m.c; break;
      case 'correct':
        if (m.why === 'speed') stats.correct++;
        Object.assign(this, { f: m.f, x: m.x, z: m.z });
        this.reset();
        break;
      case 'obj': stats.obj++; this.objs.set(m.id, m.state); break;
      case 'objs': this.objs = new Map(m.s); break;
      case 'noise': stats.noise++; break;
      case 'phase':
        this.phase = m.phase;
        if (m.phase === 'playing') stats.rounds++;
        if (m.phase === 'ended') this.releaseAt = 0;      // caught in the last game is not caught in the next one
        if (m.phase === 'ended' && free) { this.reset(); setTimeout(() => { if (this.ws && !stopping) send(this.ws, { t: 'back', stay: true }); }, 1500 + Math.random() * 2500); }
        if (m.phase === 'playing' && !this.started) { this.started = true; stats.night++; }
        break;
      case 'caught':
        if (m.id === this.id) {
          if (!this.releaseAt) { stats.caught++; this.selfRelease = Math.random() < 0.3; }
          this.releaseAt = m.releaseAt;
        }
        break;
      case 'rescued':
        if (m.id === this.id) {
          if (m.by === null) stats.stood++; else stats.rescued++;
          this.releaseAt = 0;
        }
        if (m.id === this.target) this.reset();
        break;
    }
  }
  route(floor: FloorId, pos: Vec2, then?: () => void) {
    const path = findPath(layout, { floor: this.f, pos: { x: this.x, z: this.z } }, { floor, pos });
    if (!path) return false;
    this.plan = path.slice(1);
    this.plan.at(-1)!.then = then;
    return true;
  }
  makePlan(now: number) {
    const fl = floors.get(this.f)!;
    this.run = Math.random() < 0.35;
    if (this.phase === 'playing') {
      const mate = bots.find(b => b.team === this.team && !b.selfRelease && b.releaseAt > now + 15000 && !claims.has(b.id));
      if (mate && Math.random() < 0.5 && this.route(hold.floor, roomCenter(hold), () => {
        if (mate.releaseAt > Date.now() + RULES.RESCUE_HOLD_S * 1000 + 500) {
          send(this.ws!, { t: 'rescue', target: mate.id, hold: true });
          this.waitingUntil = Date.now() + (RULES.RESCUE_HOLD_S + 1) * 1000;
        } else this.reset();
      })) {
        this.run = true;
        this.target = mate.id;
        claims.set(mate.id, this.id);
        return;
      }
      if (Math.random() < 0.2 && fl.hideSpots.length) {
        const spot = fl.hideSpots[Math.floor(Math.random() * fl.hideSpots.length)]!;
        if (this.route(this.f, spot.pos, () => {
          if (this.chaser && Math.hypot(this.chaser[0] - this.x, this.chaser[1] - this.z) < CHASER.SIGHT + 2) return;
          send(this.ws!, { t: 'hide', spot: spot.id });
          this.hiding = true;
          this.waitingUntil = Date.now() + rnd(2000, 9000);
        })) return;
      }
      if (Math.random() < 0.15 && this.chaser && Math.abs(this.chaser[1]) < 1) {
        this.run = true;
        if (this.route(this.f, { x: this.chaser[0], z: this.chaser[1] })) return;
      }
    }
    const edge = annexEdge(fl) + 3;
    if (Math.random() < 0.2) {
      const door = fl.objects.find(o => o.kind === 'door' && o.state !== 'locked' && o.pos.x > edge &&
        Math.abs(o.pos.x - this.x) < 5 && Math.abs(o.pos.z) === WORLD.CORRIDOR_HALF && (doorsUsed.get(o.id) ?? 0) < now);
      if (door && this.route(this.f, { x: door.pos.x, z: Math.sign(door.pos.z) * 0.6 }, () => {
        send(this.ws!, { t: 'interact', id: door.id, action: (this.objs.get(door.id) ?? door.state) === 'open' ? 'close' : 'open' });
      })) {
        doorsUsed.set(door.id, now + 15000);
        return;
      }
    }
    this.route(this.f, { x: rnd(edge, floorExtent(fl) - 3), z: rnd(-0.9, 0.9) });
  }
  step(dt: number, now: number) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN || this.phase === 'paused' || this.phase === 'ended' || this.phase === 'lobby' || this.phase === 'intro') return;  // the server drops pose before the night
    if (this.releaseAt) {
      if (now > this.releaseAt + 150 && now > this.waitingUntil) {
        send(this.ws, { t: 'standUp' });
        this.waitingUntil = now + 2000;
      }
      return;
    }
    if (now < this.waitingUntil) return;
    if (this.hiding) { send(this.ws, { t: 'hide', spot: null }); this.hiding = false; }
    if (!this.plan.length) {
      if (this.target) this.reset();
      this.makePlan(now);
    }
    const s = this.plan[0];
    if (!s) return;
    const speed = (this.run ? PLAYER.RUN : PLAYER.WALK) * dt;
    const dx = s.pos.x - this.x, dz = s.pos.z - this.z, d = Math.hypot(dx, dz);
    const arrived = d <= speed || s.floor !== this.f;
    if (arrived) { this.f = s.floor; this.x = s.pos.x; this.z = s.pos.z; this.plan.shift(); }
    else { this.x += dx / d * speed; this.z += dz / d * speed; this.yaw = Math.atan2(-dx, -dz); }
    send(this.ws, { t: 'pose', f: this.f, x: this.x, z: this.z, yaw: this.yaw, run: this.run ? 1 : 0, crouch: 0 });
    if (arrived) s.then?.();
  }
}

let teacher: WebSocket | undefined;
async function createRoom() {
  return new Promise<string>((ready, reject) => {
    const timer = setTimeout(() => reject(Error('Teacher connection timed out')), 15000);
    connect({ t: 'hello', room: '', name: '', role: 'teacher', mode: args.mode as 'free' | 'separate' | 'shared', pin }, (m, ws) => {
      if (m.t === 'welcome') { clearTimeout(timer); teacher = ws; if (free) send(ws, { t: 'admin', cmd: 'open' }); ready(m.room); }
      if (m.t === 'error') reject(Error(m.code));
      if (m.t === 'roster') stats.teamed = m.players.filter(p => p.team > 0).length;
      if (m.t === 'overview') for (const [id, , , , state] of m.p) {
        if (state === STATE_CODE.hidden) {
          if (!hidden.has(id)) stats.hidden++;
          hidden.add(id);
        } else hidden.delete(id);
      }
    });
  });
}

if (args.local) await startServer();
const code = args.room ?? await createRoom();
t0 = performance.now();
record({ count, duration, startAfter });
const bots = Array.from({ length: count }, (_, i) => new Bot(i, code));
let last = Date.now();
const loop = setInterval(() => {
  const now = Date.now(), dt = (now - last) / 1000;
  last = now;
  for (const b of bots) b.step(Math.min(dt, 0.15), now);
}, 1000 / NET.POSE_HZ);
if (free) {
  connect({ t: 'hello', name: '', role: 'teacher', mode: 'free', screen: true, pin } as Extract<C2S, { t: 'hello' }>, m => { if (m.t === 'news') stats.news++; });
  setTimeout(() => { record({ start: true }); bots.slice(0, roomCount).forEach((b, i) => setTimeout(() => b.go(), i * stagger)); }, startAfter);
  if (cycle) { let n = 0; setInterval(() => { if (!stopping) send(teacher!, { t: 'admin', cmd: 'end', arg: n++ % roomCount + 1 }); }, cycle); }
} else if (teacher && startAfter > 0 && startAfter < duration) setTimeout(() => {
  record({ start: true });
  send(teacher!, { t: 'admin', cmd: 'start' });
}, startAfter);
if (!args.local) setInterval(() => record({}), 30000);
setTimeout(() => {
  stopping = true;
  clearInterval(loop);
  record({ done: true, errorMsgs: [...errorMsgs] });
  if (args.local && duration >= 30000 && !writeLoadReport(out)) process.exitCode = 1;
  for (const b of bots) b.ws?.close();
  teacher?.close();
  const startExpected = teacher && startAfter > 0 && startAfter < duration;
  if (stats.welcome !== count || Object.keys(stats.errors).length || stats.closed !== stats.reconnected ||
      (free ? stats.night !== count : startExpected && (stats.night !== count || stats.intro !== count || stats.teamed !== count))) process.exitCode = 1;
  setTimeout(() => process.exit(), 500);
}, duration + (args.local ? 1000 : 0)); // Allow the last server interval to flush before closing sockets.
