// Solo play without a server (T3-45, ?mode=solo): the real server Hub/Room/chaser run in this tab and the real client
// network layer (net/createNet) talks to them through an in-memory socket. Nothing here changes game rules: the host only
// plays the teacher's part (open a class, pick difficulty, press start) and, for test options, uses Room's public fields.
import { DIFFICULTIES, NET, RULES, type Difficulty } from '@sehwa/shared/constants';
import { FLOOR_INDEX, annexEdge, floorExtent, stairGeom } from '@sehwa/shared/layout';
import type { C2S, S2C } from '@sehwa/shared/protocol';
import type { FloorId } from '@sehwa/shared/types';
import { FLOORS } from '../../../server/src/data';
import { Hub } from '../../../server/src/hub';
import type { Conn, Room, Session } from '../../../server/src/room';
import type { SocketLike } from '../net';

/** The one player's name (no nickname form in solo). */
export const SOLO_NAME = '나';
/** How long the waiting screen shows at least before the host presses start (intro path only). */
export const SOLO_LOBBY_MS = 2500;
/** T5-85: the host then waits for this one device to finish building the 3D (C load), up to this long. */
export const SOLO_READY_MS = 90_000;
const PIN = 'solo';

export interface SoloOptions {
  /** false = no chaser (walk the building). */
  chaser: boolean;
  /** Start on this floor in the corridor in front of the central stairs, night already running (skips the day cut). */
  floor: FloorId | null;
  difficulty: Difficulty;
  /** false = skip the day cut (night starts at once in the team classroom). */
  intro: boolean;
  /** team count shown on the waiting screen (default 4; ?teams=6 for the 6-card layout) */
  teams: number;
  /** T5-85: this tab builds the 3D while it waits and says so (C load): do not press start before it has begun to (SOLO_READY_MS at most) */
  waitLoad?: boolean;
}

/** ?chaser=0 &floor=2F &difficulty=easy|normal|hard (default easy) &intro=0 &teams=4..6 */
export function parseSolo(q: URLSearchParams): SoloOptions {
  const f = q.get('floor');
  const d = q.get('difficulty');
  return {
    chaser: q.get('chaser') !== '0',
    floor: f && f in FLOOR_INDEX && FLOORS.has(f as FloorId) ? (f as FloorId) : null,
    difficulty: d && (DIFFICULTIES as readonly string[]).includes(d) ? (d as Difficulty) : 'easy',
    intro: q.get('intro') !== '0',
    teams: Math.min(6, Math.max(2, Number(q.get('teams')) || 4)),
  };
}

export interface SoloClock {
  /** Server clock in ms (Date.now in the browser). */
  now(): number;
  every(fn: () => void, ms: number): unknown;
  later(fn: () => void, ms: number): unknown;
  cancel(id: unknown): void;
  /** Run soon, after the current call returns, in order (queueMicrotask). Keeps server and client from re-entering each other. */
  defer(fn: () => void): void;
}

export interface Solo {
  hub: Hub;
  room: Room;
  /** Reconnect token of the prepared player: send it in the client's hello so the client takes that seat. */
  token: string;
  /** For createNet's deps.socket. Each call is a new connection to the in-tab Hub. */
  socket(url: string): SocketLike;
  /** chaser: false, but she is called in for one scene ('스토리만 보기', solo/story.ts): do not send her away meanwhile */
  guest: boolean;
  stop(): void;
}

/** Corridor spot in front of the floor's central staircase (closest to the middle of the main wing), facing along the corridor. */
export function stairFront(f: FloorId): { f: FloorId; x: number; z: number; yaw: number } {
  const fl = FLOORS.get(f)!;
  const mid = (annexEdge(fl) + floorExtent(fl)) / 2;
  const s = [...fl.stairs].sort((a, b) => Math.abs((a.x0 + a.x1) / 2 - mid) - Math.abs((b.x0 + b.x1) / 2 - mid))[0];
  if (!s) return { f, x: mid, z: 0, yaw: 0 };
  return { f, x: Math.round(stairGeom(s).cx * 100) / 100, z: 0, yaw: 0 };
}

export function createSolo(opts: SoloOptions, clock: SoloClock): Solo {
  let n = 0;
  const hub = new Hub({ teacherPin: PIN, newToken: () => `solo${++n}` });
  const say = (s: Session, m: C2S) => hub.message(s, JSON.stringify(m), clock.now());
  let now = clock.now();

  // Teacher part: a silent connection that opens the class and sets difficulty.
  const teacher = hub.open({ send: () => {}, close: () => {} }, now);
  say(teacher, { t: 'hello', role: 'teacher', name: 'solo', pin: PIN, mode: 'separate', teams: opts.teams });
  const room = hub.current!;
  say(teacher, { t: 'admin', cmd: 'difficulty', arg: opts.difficulty });

  // The player is made on a placeholder connection first, so the night can be set up before the screen attaches (by token).
  let token = '';
  const holder: Session = hub.open({
    send: (d) => { if (!token) { const m = JSON.parse(d) as S2C; if (m.t === 'welcome') token = m.token; } },
    close: () => clock.defer(() => hub.close(holder, clock.now())),
  }, now);
  say(holder, { t: 'hello', role: 'student', name: SOLO_NAME });
  const pid = holder.pid!;

  const timers: unknown[] = [];
  const noChaser = () => { if (!opts.chaser) room.chasers.clear(); };
  if (opts.intro && !opts.floor) {
    // Waiting screen → teacher start → day cut → night, all on the real clock. The start is pressed once this device has announced that it is
    // building (a slow page may take longer than SOLO_LOBBY_MS just to get here); the Room then holds it until the device is ready.
    room.readyWaitMs = SOLO_READY_MS;
    const press = (left: number) => {
      if (opts.waitLoad && left > 0 && (room.players.get(pid)?.load ?? null) === null) { timers.push(clock.later(() => press(left - 100), 100)); return; }
      say(teacher, { t: 'admin', cmd: 'start' });
    };
    timers.push(clock.later(() => press(SOLO_READY_MS), SOLO_LOBBY_MS));
  } else {
    // Skip the day cut: start now and move the night's 0 s to now, so the first tick begins the night (Room fields are public).
    say(teacher, { t: 'admin', cmd: 'start' });
    noChaser();
    room.introAt = now - RULES.INTRO_S * 1000;
    room.nightAt = now;
    hub.tick(now);
    const p = room.players.get(pid);
    if (opts.floor && p) room.place(p, stairFront(opts.floor), 'spawn', now);
  }
  // no chaser asked for: she is made when the class starts, which may be later than the press (above)
  timers.push(clock.every(() => { if (!opts.chaser && !solo.guest && room.chasers.size) noChaser(); hub.tick((now = clock.now())); }, 1000 / NET.TICK_HZ));

  function socket(): SocketLike {
    let sess: Session | null = null;
    const s: SocketLike & { readyState: number } = {
      readyState: 0,
      onopen: null, onclose: null, onmessage: null, onerror: null,
      send(data: string) {
        if (s.readyState !== 1 || !sess) return;
        const at = sess;
        clock.defer(() => { if (!at.dead && s.readyState === 1) hub.message(at, data, clock.now()); });
      },
      close(code = 1000) { shut(code); },
    };
    function shut(code: number) {
      if (s.readyState === 3) return;
      s.readyState = 3;
      const at = sess;
      clock.defer(() => { if (at) hub.close(at, clock.now()); s.onclose?.({ code }); });
    }
    const conn: Conn = {
      send: (d) => clock.defer(() => { if (s.readyState === 1) s.onmessage?.({ data: d }); }),
      close: (code) => shut(code ?? 1000),
    };
    clock.defer(() => {
      if (s.readyState !== 0) return;
      sess = hub.open(conn, clock.now());
      s.readyState = 1;
      s.onopen?.();
    });
    return s;
  }

  const solo: Solo = {
    hub, room, token, socket, guest: false,
    stop() { for (const t of timers) clock.cancel(t); },
  };
  return solo;
}

export function browserClock(): SoloClock {
  return {
    now: () => Date.now(),
    every: (fn, ms) => setInterval(fn, ms),
    later: (fn, ms) => setTimeout(fn, ms),
    cancel: (id) => { clearInterval(id as ReturnType<typeof setInterval>); clearTimeout(id as ReturnType<typeof setTimeout>); },
    defer: (fn) => queueMicrotask(fn),
  };
}
