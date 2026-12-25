import { beforeEach, describe, expect, it } from 'vitest';
import { NET, RULES } from '@sehwa/shared/constants';
import { CLOSE, type C2S, type S2C } from '@sehwa/shared/protocol';
import { CLASS_RETRY_MS, RETRY_MS, createNet, type GameNet, type SocketLike } from './index';

class FakeSocket implements SocketLike {
  readyState = 0;
  sent: C2S[] = [];
  onopen: (() => void) | null = null;
  onclose: ((e: { code: number }) => void) | null = null;
  onmessage: ((e: { data: unknown }) => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(readonly url: string) {}
  send(d: string) { this.sent.push(JSON.parse(d) as C2S); }
  close() { this.drop(1000); }
  open() { this.readyState = 1; this.onopen?.(); }
  push(m: S2C) { this.onmessage?.({ data: JSON.stringify(m) }); }
  drop(code: number) { this.readyState = 3; this.onclose?.({ code }); }
}

let sockets: FakeSocket[];
let clock: number;
let timers: { at: number; fn: () => void }[];
let store: Map<string, string>;
let net: GameNet;
const last = () => sockets.at(-1)!;
function advance(ms: number) {
  clock += ms;
  const due = timers.filter((t) => t.at <= clock);
  timers = timers.filter((t) => t.at > clock);
  for (const t of due) t.fn();
}
const welcome = (over: Partial<Extract<S2C, { t: 'welcome' }>> = {}): S2C => ({
  t: 'welcome', you: 3, role: 'student', token: 'tok-a', room: '1234', phase: 'lobby', players: [], endsAt: null,
  pos: { f: '3F', x: 1, z: 0, yaw: 0 }, teams: 5, ...over,
});

beforeEach(() => {
  sockets = []; clock = 0; timers = []; store = new Map();
  net = createNet({
    socket: (u) => { const s = new FakeSocket(u); sockets.push(s); return s; },
    storage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => void store.set(k, v), removeItem: (k) => void store.delete(k) },
    now: () => clock,
    later: (fn, ms) => { const t = { at: clock + ms, fn }; timers.push(t); return t; },
    cancel: (id) => { timers = timers.filter((t) => t !== id); },
    random: () => rnd,
  });
});
let rnd = 0.999;

async function join(hello: C2S = { t: 'hello', name: '가', role: 'student' }) {
  const p = net.connect('ws://test');
  last().open();
  await p;
  net.send(hello);
  last().push(welcome());
}

describe('net (CONTRACTS 1)', () => {
  it('connect rejects when the socket never opens', async () => {
    const p = net.connect('ws://x');
    last().drop(1006);
    await expect(p).rejects.toThrow();
  });
  it('on/unsubscribe, count from welcome, move sends setTeam', async () => {
    const seen: string[] = [];
    const off = net.on('roster', (m) => seen.push(String(m.players.length)));
    expect(net.count).toBe(RULES.MAX_TEAMS);
    await join();
    expect(net.count).toBe(5);
    expect(net.connected).toBe(true);
    last().push({ t: 'roster', players: [] });
    off();
    last().push({ t: 'roster', players: [] });
    expect(seen).toEqual(['0']);
    net.move(4, 2);
    expect(last().sent.at(-1)).toEqual({ t: 'setTeam', id: 4, team: 2 });
  });
  it('a throwing handler does not stop the others', async () => {
    let ok = false;
    const err = console.error; console.error = () => {};
    net.on('roster', () => { throw new Error('x'); });
    net.on('roster', () => { ok = true; });
    await join();
    last().push({ t: 'roster', players: [] });
    console.error = err;
    expect(ok).toBe(true);
  });
  it('drops the connection → reconnects with the token, backing off', async () => {
    await join();
    const first = last();
    first.drop(1006);
    expect(net.connected).toBe(false);
    expect(sockets).toHaveLength(1);
    advance(RETRY_MS);
    expect(sockets).toHaveLength(2);
    last().drop(1006);                  // still down
    advance(RETRY_MS);
    expect(sockets).toHaveLength(2);    // second wait is 2 × RETRY_MS
    advance(RETRY_MS);
    expect(sockets).toHaveLength(3);
    last().open();
    expect(last().sent[0]).toEqual({ t: 'hello', name: '가', role: 'student', token: 'tok-a' });
    last().push(welcome());
    expect(net.connected).toBe(true);
  });
  it('never stores or resends the teacher pin; reload reuses the tab token of the same role', async () => {
    const p = net.connect('ws://t'); last().open(); await p;
    net.send({ t: 'hello', name: '교사', role: 'teacher', pin: '9999', teams: 4 });
    expect(last().sent[0]).toMatchObject({ pin: '9999', teams: 4 });
    last().push(welcome({ you: 0, role: 'teacher', token: 'tok-t', room: '5555', pos: null }));
    expect([...store.values()].join()).not.toContain('9999');
    last().drop(1006); advance(RETRY_MS); last().open();
    expect(last().sent[0]).toEqual({ t: 'hello', name: '교사', role: 'teacher', token: 'tok-t' });
    // a fresh page in the same tab (one class per server, T3-17: no room code to match)
    net.close();
    const q = net.connect('ws://t'); last().open(); await q;
    net.send({ t: 'hello', name: '교사', role: 'teacher', pin: '1' });
    expect(last().sent[0]).toMatchObject({ token: 'tok-t', pin: '1' });
    // the same tab entering as a student does not use the teacher token
    net.close();
    const r = net.connect('ws://t'); last().open(); await r;
    net.send({ t: 'hello', room: '5555', name: '가', role: 'student' });
    expect(last().sent[0]).toEqual({ t: 'hello', name: '가', role: 'student' });
  });
  it('no reconnect after a CLOSE code; kicked forgets the token', async () => {
    await join();
    last().drop(CLOSE.REPLACED);
    advance(RETRY_MAX());
    expect(sockets).toHaveLength(1);
    await join();
    last().drop(CLOSE.KICKED);
    advance(RETRY_MAX());
    expect(sockets).toHaveLength(2);
    expect(store.size).toBe(0);
  });
  it('reconnect waits are jittered between half and the full backoff (T2-5a ①)', async () => {
    rnd = 0;
    await join();
    last().drop(1006);
    advance(RETRY_MS / 2 - 1);
    expect(sockets).toHaveLength(1);
    advance(1);
    expect(sockets).toHaveLength(2);       // 0.5 × RETRY_MS
    rnd = 0.999;
  });
  it('a dead teacher token is forgotten: BAD_PIN close, or roomNotFound before welcome (T2-5a ③)', async () => {
    const p = net.connect('ws://t'); last().open(); await p;
    net.send({ t: 'hello', name: '교사', role: 'teacher', pin: '9999' });
    last().push(welcome({ you: 0, role: 'teacher', token: 'tok-t', room: '5555', pos: null }));
    expect(store.size).toBe(1);
    last().drop(1006); advance(RETRY_MS); last().open();
    expect(last().sent[0]).toMatchObject({ token: 'tok-t' });
    last().drop(CLOSE.BAD_PIN);              // server restarted: token unknown, no pin → badPin
    expect(store.size).toBe(0);
    advance(RETRY_MAX());
    expect(sockets).toHaveLength(2);
    // student: reconnect lands on a room that no longer exists
    await join();
    expect(store.size).toBe(1);
    last().drop(1006); advance(RETRY_MS); last().open();
    last().push({ t: 'error', code: 'roomNotFound', msg: '' });
    expect(store.size).toBe(0);
    net.send({ t: 'hello', room: '1234', name: '가', role: 'student' });
    expect(last().sent.at(-1)).toEqual({ t: 'hello', name: '가', role: 'student' });
  });
  it('noClass (T3-17): forgets the token, resends the same hello every CLASS_RETRY_MS until welcome, also across a dropped socket', async () => {
    store.set('sehwa.session', JSON.stringify({ role: 'student', token: 'old' }));
    const p = net.connect('ws://s'); last().open(); await p;
    net.send({ t: 'hello', name: '가', role: 'student' });
    expect(last().sent[0]).toEqual({ t: 'hello', name: '가', role: 'student', token: 'old' });
    last().push({ t: 'error', code: 'noClass', msg: '' });
    expect(store.size).toBe(0);
    advance(CLASS_RETRY_MS - 1);
    expect(last().sent).toHaveLength(1);
    advance(1);
    expect(last().sent.at(-1)).toEqual({ t: 'hello', name: '가', role: 'student' });
    last().push({ t: 'error', code: 'noClass', msg: '' });
    last().drop(1006);                     // Wi-Fi blip while waiting: a new socket, same hello
    advance(RETRY_MS);
    expect(sockets).toHaveLength(2);
    last().open();
    expect(last().sent[0]).toEqual({ t: 'hello', name: '가', role: 'student' });
    last().push(welcome());
    expect(net.connected).toBe(true);
    advance(CLASS_RETRY_MS * 3);
    expect(last().sent).toHaveLength(1);   // no more retries after welcome
    expect(sockets).toHaveLength(2);
  });
  it('noClass retry stops on close(); a CLOSE code while waiting does not reconnect', async () => {
    const p = net.connect('ws://s'); last().open(); await p;
    net.send({ t: 'hello', name: '가', role: 'student' });
    last().push({ t: 'error', code: 'noClass', msg: '' });
    net.close();
    advance(CLASS_RETRY_MS * 2);
    expect(sockets).toHaveLength(1);
    expect(sockets[0]!.sent).toHaveLength(1);
    const q = net.connect('ws://s'); last().open(); await q;
    net.send({ t: 'hello', name: '가', role: 'student' });
    last().push({ t: 'error', code: 'noClass', msg: '' });
    last().drop(CLOSE.TIMEOUT);
    advance(CLASS_RETRY_MS * 2);
    expect(sockets).toHaveLength(2);
  });
  it('new game (admin new, T3-17): a second welcome with a new room saves the new token and drops the old watch target', async () => {
    const p = net.connect('ws://t'); last().open(); await p;
    net.send({ t: 'hello', name: '교사', role: 'teacher', pin: '9' });
    last().push(welcome({ you: 0, role: 'teacher', token: 'tok-t', room: '5555', pos: null }));
    net.watch({ p: 3 });
    last().push({ t: 'watching', target: { p: 3 }, world: 0 });
    last().push(welcome({ you: 0, role: 'teacher', token: 'tok-t2', room: '6666', pos: null }));
    expect(JSON.parse(store.get('sehwa.session')!)).toMatchObject({ role: 'teacher', token: 'tok-t2' });
    last().drop(1006); advance(RETRY_MS); last().open();
    expect(last().sent[0]).toEqual({ t: 'hello', name: '교사', role: 'teacher', token: 'tok-t2' });
    last().push(welcome({ you: 0, role: 'teacher', token: 'tok-t2', room: '6666', pos: null }));
    expect(last().sent.filter((m) => m.t === 'watch')).toHaveLength(0);
  });
  it('teacher hello (T5-105): PIN, device mark, keep and pass go out once; a reconnect uses the token only', async () => {
    const p = net.connect('ws://t'); last().open(); await p;
    net.send({ t: 'hello', role: 'teacher', name: 'T', pin: '1', device: 'd', keep: true });
    expect(last().sent.at(-1)).toMatchObject({ t: 'hello', role: 'teacher', pin: '1', device: 'd', keep: true });
    net.send({ t: 'hello', role: 'teacher', name: 'T', pass: 'p' });
    expect(last().sent.at(-1)).toMatchObject({ pass: 'p' }); expect(last().sent.at(-1)).not.toHaveProperty('pin');
  });
  it('student hello (T5-117): the device mark goes along on every try: before the class opens, on a reconnect, and after a dead token', async () => {
    const p = net.connect('ws://t'); last().open(); await p;
    net.send({ t: 'hello', role: 'student', name: '하늘', device: 'd1' }); expect(last().sent.at(-1)).toMatchObject({ role: 'student', device: 'd1' });
    last().push({ t: 'error', code: 'noClass', msg: '' }); advance(CLASS_RETRY_MS); expect(last().sent.at(-1)).toMatchObject({ role: 'student', name: '하늘', device: 'd1' });
    last().push(welcome({ token: 'tok-s' })); last().drop(1006); advance(RETRY_MS); last().open(); expect(last().sent[0]).toMatchObject({ role: 'student', token: 'tok-s', device: 'd1' });
    last().push({ t: 'error', code: 'noClass', msg: '' }); advance(CLASS_RETRY_MS); expect(last().sent.at(-1)).toMatchObject({ device: 'd1' }); expect(last().sent.at(-1)).not.toHaveProperty('token');
  });
  it('teacher watch/unwatch: sends watch, snaps feed getInterpolated, resent after reconnect, gone clears it (T3-16)', async () => {
    const p = net.connect('ws://t'); last().open(); await p;
    net.send({ t: 'hello', room: '', name: '교사', role: 'teacher', pin: '9999' });
    last().push(welcome({ you: 0, role: 'teacher', token: 'tok-t', room: '5555', pos: null }));
    net.watch({ p: 3 });
    expect(last().sent.at(-1)).toEqual({ t: 'watch', target: { p: 3 } });
    expect(net.watching).toBeNull();
    last().push({ t: 'watching', target: { p: 3 }, world: 0 });
    expect(net.watching).toEqual({ p: 3 });
    clock = 0;
    last().push({ t: 'snap', f: '2F', ts: 10_000, p: [[3, 5, 0, 0, 0, 0]], c: null });
    last().push({ t: 'snap', f: '2F', ts: 10_100, p: [[3, 6, 0, 0, 0, 0]], c: null });
    expect(net.getInterpolated(100 + NET.INTERP_MS)!.f).toBe('2F');
    // reconnect: the server forgot the watch, the net layer asks again after welcome
    last().drop(1006); advance(RETRY_MS); last().open();
    last().push(welcome({ you: 0, role: 'teacher', token: 'tok-t', room: '5555', pos: null }));
    expect(last().sent.at(-1)).toEqual({ t: 'watch', target: { p: 3 } });
    // switching target clears the buffer of the old view
    last().push({ t: 'snap', f: '2F', ts: 20_000, p: [[3, 6, 0, 0, 0, 0]], c: null });
    last().push({ t: 'watching', target: { c: 0 }, world: 0 });
    expect(net.getInterpolated()).toBeNull();
    // target gone: nothing to resend any more
    last().push({ t: 'watching', target: null, world: null, gone: true });
    expect(net.watching).toBeNull();
    last().drop(1006); advance(RETRY_MS); last().open();
    last().push(welcome({ you: 0, role: 'teacher', token: 'tok-t', room: '5555', pos: null }));
    expect(last().sent.some((m) => (m as { t: string }).t === 'watch')).toBe(false);
    net.watch({ c: 2 }); net.unwatch();
    expect(last().sent.at(-1)).toEqual({ t: 'watch', target: null });
  });
  it('escaped student watch (T4-10): resent after a token reconnect; the server fallback to the chaser becomes the target', async () => {
    const p = net.connect('ws://t'); last().open(); await p;
    net.send({ t: 'hello', name: '갑', role: 'student' });
    last().push(welcome({ you: 4, role: 'student', token: 'tok-s', room: '5555', pos: null }));
    net.watch({ p: 3 });
    last().push({ t: 'watching', target: { c: 0 }, world: 0 });               // 3번이 막 나갔다 → 교무부장님
    expect(net.watching).toEqual({ c: 0 });
    last().drop(1006); advance(RETRY_MS); last().open();
    last().push(welcome({ you: 4, role: 'student', token: 'tok-s', room: '5555', pos: null }));
    expect(last().sent.at(-1)).toEqual({ t: 'watch', target: { c: 0 } });
  });
  it('start flow (T3-20): setup updates count; intro sets the server clock before any snap', async () => {
    await join();
    expect(net.serverTime()).toBeNull();
    expect(net.difficulty).toBe('normal');   // welcome without difficulty = old server
    last().push({ t: 'setup', teams: 4, mode: 'separate', difficulty: 'easy' });
    expect(net.count).toBe(4);
    expect(net.difficulty).toBe('easy');   // T3-28
    clock = 100;
    last().push({ t: 'intro', ts: 50_000, at: 46_000, nightAt: 46_000 + RULES.INTRO_S * 1000, clue: 'x' });
    expect(net.serverTime()).toBe(50_000);
    expect(net.serverTime(1100)).toBe(51_000);
  });
  it('close() stops reconnecting', async () => {
    await join();
    net.close();
    advance(RETRY_MAX());
    expect(sockets).toHaveLength(1);
  });
  it('refresh (T5-3): savedSession gives role and name of the last welcome; a hello with them reuses the token', async () => {
    expect(net.savedSession()).toBeNull();
    await join({ t: 'hello', name: '나비', role: 'student' });
    expect(net.savedSession()).toEqual({ role: 'student', name: '나비' });
    net.close();   // the page reloads: same tab storage, a fresh module
    const q = net.connect('ws://t'); last().open(); await q;
    const s = net.savedSession()!;
    net.send({ t: 'hello', role: s.role, name: s.name });
    expect(last().sent[0]).toEqual({ t: 'hello', name: '나비', role: 'student', token: 'tok-a' });
    last().drop(CLOSE.KICKED);   // kicked: nothing to take back
    expect(net.savedSession()).toBeNull();
  });
  it('wake (T5-3): force drops a half-open socket and reconnects with the token now; without force it only skips the wait', async () => {
    net.wake(true);
    expect(sockets).toHaveLength(0);       // never joined: nothing to do
    await join();
    net.wake(false);
    expect(sockets).toHaveLength(1);       // connected, no force: keep it
    net.wake(true);                        // long sleep: the socket may be dead on the server side
    expect(sockets).toHaveLength(2);
    expect(net.connected).toBe(false);
    sockets[0]!.push(welcome({ token: 'stale' }));   // late message on the dropped socket: ignored
    last().open();
    expect(last().sent[0]).toEqual({ t: 'hello', name: '가', role: 'student', token: 'tok-a' });
    last().drop(1006);                     // the wake socket failed: backoff keeps going
    expect(timers).toHaveLength(1);
    net.wake(false);                       // network back: no wait
    expect(sockets).toHaveLength(3);
    expect(timers).toHaveLength(0);
    net.wake(false);                       // already opening: no second socket
    expect(sockets).toHaveLength(3);
    last().open(); last().push(welcome());
    expect(net.connected).toBe(true);
    last().drop(CLOSE.REPLACED);           // another tab took the seat: wake does not fight it
    net.wake(true);
    expect(sockets).toHaveLength(3);
  });
  it('getInterpolated renders INTERP_MS behind the estimated server clock', async () => {
    expect(net.getInterpolated()).toBeNull();
    await join();
    const server0 = 50_000;          // server clock = local + 50 000, no network delay
    clock = 0;
    last().push({ t: 'snap', f: '3F', ts: server0, p: [[7, 0, 0, 0, 0, 0]], c: null });
    clock = 100;
    last().push({ t: 'snap', f: '3F', ts: server0 + 100, p: [[7, 1, 0, 0, 0, 0]], c: null });
    const r = net.getInterpolated(100 + NET.INTERP_MS / 2)!;
    expect(r.p[0]![1]).toBeCloseTo(0.5);
    expect(net.getInterpolated(100 + NET.INTERP_MS)!.p[0]![1]).toBeCloseTo(1);
  });
});

function RETRY_MAX() { return 60_000; }
