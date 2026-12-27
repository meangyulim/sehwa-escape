// Client network layer (CONTRACTS 1·3). One WebSocket per tab: JSON messages from shared/protocol.ts,
// snapshot buffer + interpolation for remote players, and automatic token reconnect.
// The server is the source of truth: this module never changes positions on its own, it only reports them.
import { NET, RULES, type Difficulty } from '@sehwa/shared/constants';
import { CLOSE, type C2S, type S2C, type WatchTarget } from '@sehwa/shared/protocol';
import { interpolate, nextOffset, pushSnap, type Interpolated, type Snap } from './interp';

export type { Interpolated } from './interp';
type Message<K extends S2C['t']> = Extract<S2C, { t: K }>;
type Hello = Extract<C2S, { t: 'hello' }>;
type Handler = (m: S2C) => void;

/** The part of WebSocket this module uses (tests pass a fake). */
export interface SocketLike {
  readonly readyState: number;
  onopen: (() => void) | null;
  onclose: ((e: { code: number }) => void) | null;
  onmessage: ((e: { data: unknown }) => void) | null;
  onerror: (() => void) | null;
  send(data: string): void;
  close(code?: number): void;
}
type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
export interface NetDeps {
  socket(url: string): SocketLike;
  /** Per-tab storage for the reconnect token (sessionStorage). null = do not keep it. */
  storage: Store | null;
  /** Local monotonic clock in ms (performance.now). */
  now(): number;
  later(fn: () => void, ms: number): unknown;
  cancel(id: unknown): void;
  /** 0..1 for reconnect jitter (default Math.random). */
  random?(): number;
}

export interface GameNet {
  /** Opens the socket. Resolves when open, rejects if it cannot open. Send hello after this.
   *  One class per server (T3-17): hello needs no room code. If no class is open yet the server answers error noClass and this
   *  module sends the same hello again every CLASS_RETRY_MS (reconnecting if the socket drops) until welcome — the UI only shows a wait message. */
  connect(url: string): Promise<void>;
  /** Sends if open, otherwise drops (pose and the like are resent anyway). A hello is remembered (never its pin) for reconnecting. */
  send(m: C2S): void;
  /** Subscribe to one server message type. Returns an unsubscribe function. */
  on<K extends S2C['t']>(type: K, handler: (m: Message<K>) => void): () => void;
  /** Remote players and the chaser on the floor of the latest snaps, NET.INTERP_MS behind the server.
   *  now = local performance.now() time (requestAnimationFrame's timestamp works). null before the first snap. */
  getInterpolated(now?: number): Interpolated | null;
  /** Estimated server clock in ms (same clock as endsAt, intro.at/nightAt, caught.releaseAt) at local time now. Learned from snap.ts and,
   *  while waiting or in the day cut where snaps may be absent, from welcome.ts (T5-85) and intro.ts (T3-20). null before any arrives. */
  serverTime(now?: number): number | null;
  /** Team count of the room (welcome.teams, then S setup while waiting — T3-20). RULES.MAX_TEAMS until welcome. */
  readonly count: number;
  /** Difficulty of the room (welcome.difficulty, then S setup while waiting — T3-28). 'normal' until welcome or from an old server. */
  readonly difficulty: Difficulty;
  /** Teacher: move a student to a team in the lobby (C setTeam). */
  move(id: number, team: number): void;
  /** Teacher spectating (T3-16): follow a student `{p: id}` or the chaser of a world `{c: world}` (C watch). While watching, the
   *  target's floor snaps arrive like a student's, so getInterpolated() is the spectator view, and objs/obj keep the world in sync.
   *  Remembered and sent again after a token reconnect (the server forgets it per connection). Switching target clears the snap buffer.
   *  Escaped students use the same call (T4-10, shared night only): targets are `{c: 0}` or a student still inside; the server answers
   *  `watching {c: 0}` instead when the target is not allowed or later escapes/disconnects, and floor messages (snap·noise·chaserSay·hideOpen)
   *  then come from the watched floor instead of the student's own. A refreshed escaped student calls watch({c: 0}) itself after welcome. */
  watch(target: WatchTarget): void;
  /** Stop spectating (C watch null). */
  unwatch(): void;
  /** Current spectating target as last confirmed by the server (S watching), null when not watching or the target is gone. */
  readonly watching: WatchTarget | null;
  /** True while a welcomed session is open. */
  readonly connected: boolean;
  /** The seat this tab can take back without the form (T5-3): role and name of the last welcome, kept in sessionStorage across a
   *  refresh. null when there is none (never joined, kicked, or the token proved dead). Send `hello {role, name}` and the saved
   *  token goes with it. */
  savedSession(): { role: Hello['role']; name: string } | null;
  /** The page came back (T5-3: tablet woke up, tab shown again, network back). force = the socket may be half-open after a long
   *  sleep (the server drops a silent link within 2 × HEARTBEAT_MS): drop it and reconnect with the token now. Without force it only
   *  skips the remaining backoff wait when already disconnected. Does nothing before the first welcome, after close() or a CLOSE code. */
  wake(force: boolean): void;
  /** Close for good (no reconnect). */
  close(): void;
}

const TOKEN_KEY = 'sehwa.session';
const OPEN = 1;
/** Reconnect wait: RETRY_MS × 2^n up to RETRY_MAX_MS, times a random 0.5..1 (jitter, so 30 tablets dropped by one Wi-Fi blip
 *  do not all come back in the same instant), forever until welcome or a CLOSE code. */
export const RETRY_MS = 500;
export const RETRY_MAX_MS = 5000;
/** A tab hidden at least this long is reconnected when shown again (net.wake(true)): about one server heartbeat (SRV.HEARTBEAT_MS),
 *  after which a sleeping tablet's socket is likely dead on the server side while the browser still thinks it is open. */
export const WAKE_MS = 10_000;
/** While the server says noClass (no class open yet, T3-17), the hello is sent again this often. */
export const CLASS_RETRY_MS = 3000;

interface Saved { role: Hello['role']; token: string; name?: string }
/** What a hello keeps besides the name and the token until the class lets this tab in (never the pin) */
const want = (h: Hello): Pick<Hello, 'mode' | 'teams' | 'screen'> => ({ mode: h.mode, teams: h.teams, ...(h.screen ? { screen: true as const } : {}) });
/** A student's device mark goes along on every hello, the first try before the class opens and each reconnect too: the teacher may keep this device out (T5-117). The teacher's goes out once, with the PIN */
const mark = (h: Hello): { device?: string } => (h.role === 'student' && h.device ? { device: h.device } : {});

export function createNet(deps: NetDeps): GameNet {
  const handlers = new Map<string, Set<Handler>>();
  let ws: SocketLike | null = null;
  let url = '';
  let hello: Hello | null = null;      // last hello without pin; after welcome it carries the token
  let welcomed = false;
  let stopped = false;
  let parked = false;                 // the server closed with a CLOSE code (kicked, replaced by another tab…): wake() leaves it alone
  let tries = 0;
  let timer: unknown = null;
  let classTimer: unknown = null;     // noClass: next hello retry
  let waitingClass = false;
  let room: string | null = null;     // welcome.room of the current game (changes on a new game, admin new)
  let teams: number = RULES.MAX_TEAMS;
  let difficulty: Difficulty = 'normal';
  let offset: number | null = null;
  const snaps: Snap[] = [];
  let watchWant: WatchTarget | null = null;   // what this tab asked to watch (resent after reconnect)
  let watching: WatchTarget | null = null;    // what the server confirmed

  function load(): Saved | null {
    try {
      const v = JSON.parse(deps.storage?.getItem(TOKEN_KEY) ?? 'null') as Saved | null;
      return v && typeof v.token === 'string' && (v.role === 'student' || v.role === 'teacher') ? v : null;
    } catch { return null; }
  }
  function save(v: Saved | null) {
    try { if (v) deps.storage?.setItem(TOKEN_KEY, JSON.stringify(v)); else deps.storage?.removeItem(TOKEN_KEY); } catch { /* private mode */ }
  }

  function dispatch(m: S2C) {
    switch (m.t) {
      case 'welcome':
        welcomed = true; tries = 0; teams = m.teams; difficulty = m.difficulty ?? 'normal';
        waitingClass = false;
        if (classTimer !== null) { deps.cancel(classTimer); classTimer = null; }
        snaps.length = 0; offset = m.ts !== undefined ? m.ts - deps.now() : null;     // the first guess of the server clock (T5-85); snaps and intro make it exact
        if (hello) hello = { t: 'hello', name: hello.name, role: m.role, token: m.token, ...(hello.screen ? { screen: true as const } : {}), ...mark(hello) };
        save({ role: m.role, token: m.token, ...(hello?.name ? { name: hello.name } : {}) });
        if (room !== null && room !== m.room) watchWant = null;   // new game (admin new): the old target is gone
        room = m.room;
        watching = null;
        if (watchWant && ws && ws.readyState === OPEN) ws.send(JSON.stringify({ t: 'watch', target: watchWant } satisfies C2S));
        break;
      case 'watching':
        // new target or new world: the buffered snaps belong to another view
        snaps.length = 0;
        watching = m.target;
        watchWant = m.target;   // the server's latest word wins (a 'gone' for the old target is followed by the answer to a newer watch)
        break;
      case 'error':
        // A reconnect into a room that is gone (server restart, room cleaned up): forget the dead token so the next hello is fresh.
        if (!welcomed && (m.code === 'roomNotFound' || m.code === 'badPin' || m.code === 'pinLocked' || m.code === 'pinClosed' || m.code === 'noClass')) {
          save(null);
          if (hello?.token) hello = { t: 'hello', name: hello.name, role: hello.role, ...want(hello), ...mark(hello) };
        }
        // No class yet (T3-17): ask again on the same socket in a while
        if (!welcomed && m.code === 'noClass' && hello && !stopped) {
          waitingClass = true;
          if (classTimer !== null) deps.cancel(classTimer);
          classTimer = deps.later(() => {
            classTimer = null;
            if (!stopped && !welcomed && hello && ws && ws.readyState === OPEN) ws.send(JSON.stringify(hello));
          }, CLASS_RETRY_MS);
        }
        break;
      case 'setup':   // teacher changed the team count / mode / difficulty while waiting (T3-20, T3-28)
        teams = m.teams; difficulty = m.difficulty ?? difficulty;
        break;
      case 'intro':   // day cut start signal: its ts sets the clock even before any snap (T3-20)
        offset = nextOffset(offset, m.ts - deps.now());
        break;
      case 'snap':
        offset = nextOffset(offset, m.ts - deps.now());
        pushSnap(snaps, m.cf ? { f: m.f, ts: m.ts, p: m.p, c: m.c, cf: m.cf } : { f: m.f, ts: m.ts, p: m.p, c: m.c });
        break;
    }
    for (const h of handlers.get(m.t) ?? []) {
      try { h(m); } catch (e) { console.error(e); }
    }
  }

  function open(resolve?: () => void, reject?: (e: Error) => void) {
    const s = deps.socket(url);
    ws = s;
    let opened = false;
    s.onopen = () => {
      opened = true;
      if (resolve) resolve();
      else if (hello) s.send(JSON.stringify(hello));   // reconnect: same seat by token
    };
    s.onmessage = (e) => {
      if (ws !== s || typeof e.data !== 'string') return;   // a late message on a socket this tab already dropped
      let m: S2C;
      try { m = JSON.parse(e.data) as S2C; } catch { return; }
      if (m && typeof m.t === 'string') dispatch(m);
    };
    s.onerror = () => { /* onclose follows */ };
    s.onclose = (e) => {
      if (ws !== s) return;
      ws = null;
      const was = welcomed;
      welcomed = false;
      if (!opened && reject) return reject(new Error('connect failed'));
      // kicked / teacher token no longer valid / room cleaned up after the game: the saved token is useless
      if (e.code === CLOSE.KICKED || e.code === CLOSE.BAD_PIN || e.code === CLOSE.TIMEOUT) save(null);
      if (e.code >= 4000) parked = true;
      if (stopped || e.code >= 4000) return;
      // reconnect with the token, or keep waiting for the class (noClass) on a fresh socket
      if (!waitingClass && (!hello?.token || (!was && tries === 0))) return;
      if (classTimer !== null) { deps.cancel(classTimer); classTimer = null; }
      const wait = Math.min(RETRY_MAX_MS, RETRY_MS * 2 ** tries++) * (0.5 + 0.5 * (deps.random ?? Math.random)());
      timer = deps.later(() => { timer = null; if (!stopped) open(); }, wait);
    };
  }

  const api: GameNet = {
    connect(u: string) {
      url = u; stopped = false; parked = false; watchWant = null; watching = null; waitingClass = false; room = null;
      if (timer !== null) { deps.cancel(timer); timer = null; }
      if (classTimer !== null) { deps.cancel(classTimer); classTimer = null; }
      if (ws) { const old = ws; ws = null; old.close(); }
      return new Promise<void>((resolve, reject) => open(resolve, reject));
    },
    send(m: C2S) {
      if (m.t === 'hello') {
        // one class per server (T3-17): a saved token of the same role is tried first; the server treats an unknown one as a fresh join
        const saved = load();
        const token = m.token ?? (saved && saved.role === m.role ? saved.token : undefined);
        hello = { t: 'hello', name: m.name, role: m.role, token, ...want(m), ...mark(m) };
        // the PIN and the remembered-device pass go out once and are not kept here, nor is the teacher's device mark that belongs to them (T5-105)
        m = { ...hello, ...(m.pin !== undefined ? { pin: m.pin } : {}), ...(m.device ? { device: m.device } : {}), ...(m.keep ? { keep: true as const } : {}), ...(m.pass ? { pass: m.pass } : {}) };
      }
      if (ws && ws.readyState === OPEN) ws.send(JSON.stringify(m));
    },
    on(type, handler) {
      let set = handlers.get(type);
      if (!set) handlers.set(type, (set = new Set()));
      set.add(handler as Handler);
      return () => { set.delete(handler as Handler); };
    },
    getInterpolated(now = deps.now()) {
      return offset === null ? null : interpolate(snaps, now + offset - NET.INTERP_MS);
    },
    serverTime(now = deps.now()) { return offset === null ? null : now + offset; },
    get count() { return teams; },
    get difficulty() { return difficulty; },
    move(id: number, team: number) { api.send({ t: 'setTeam', id, team }); },
    watch(target: WatchTarget) { watchWant = target; api.send({ t: 'watch', target }); },
    unwatch() { watchWant = null; api.send({ t: 'watch', target: null }); },
    get watching() { return watching; },
    get connected() { return welcomed && ws !== null; },
    savedSession() {
      const v = load();
      return v && typeof v.name === 'string' && v.name ? { role: v.role, name: v.name } : null;
    },
    wake(force: boolean) {
      // only a session that has a seat to go back to (or is waiting for the class) and was not stopped on purpose
      if (stopped || parked || !url || !hello || (!hello.token && !waitingClass)) return;
      if (welcomed && ws && !force) return;
      if (!force && timer === null && !welcomed && ws) return;   // a reconnect socket is already opening
      if (timer !== null) { deps.cancel(timer); timer = null; }
      if (classTimer !== null) { deps.cancel(classTimer); classTimer = null; }
      const old = ws; ws = null; welcomed = false;
      try { old?.close(); } catch { /* already gone */ }
      tries = Math.max(tries, 1);   // so a failed wake socket keeps retrying with backoff (onclose skips a first try that never welcomed)
      open();
    },
    close() {
      stopped = true; waitingClass = false;
      if (timer !== null) { deps.cancel(timer); timer = null; }
      if (classTimer !== null) { deps.cancel(classTimer); classTimer = null; }
      const s = ws; ws = null; welcomed = false;
      s?.close();
    },
  };
  return api;
}

function browserDeps(): NetDeps {
  let storage: Store | null = null;
  try { storage = window.sessionStorage; } catch { /* blocked */ }
  return {
    socket: (u) => new WebSocket(u) as unknown as SocketLike,
    storage,
    now: () => performance.now(),
    later: (fn, ms) => setTimeout(fn, ms),
    cancel: (id) => clearTimeout(id as ReturnType<typeof setTimeout>),
  };
}

export const net: GameNet = createNet(browserDeps());

// Tablet sleep / tab switch / Wi-Fi back (T5-3): reconnect right away instead of waiting for a half-open socket to time out.
if (typeof document !== 'undefined' && typeof window !== 'undefined') {
  let hiddenAt: number | null = document.hidden ? performance.now() : null;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { hiddenAt = performance.now(); return; }
    const away = hiddenAt === null ? 0 : performance.now() - hiddenAt;
    hiddenAt = null;
    net.wake(away >= WAKE_MS);
  });
  window.addEventListener('online', () => net.wake(false));
  window.addEventListener('pageshow', (e) => { if (e.persisted) net.wake(true); });   // restored from the back/forward cache
}
