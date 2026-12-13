// T3-45: solo host = the real server Room in the tab, reached by the real client net through an in-memory socket.
import { describe, expect, it } from 'vitest';
import { NET, RULES } from '@sehwa/shared/constants';
import type { S2C } from '@sehwa/shared/protocol';
import { createNet, type GameNet } from '../net';
import { createSolo, parseSolo, SOLO_LOBBY_MS, SOLO_NAME, stairFront, type Solo, type SoloClock } from './host';

/** Manual clock: timers run on advance(), deferred calls on flush(). */
function fakeClock() {
  let t = 1_000_000, seq = 0;
  let jobs: { id: number; at: number; every: number; fn: () => void }[] = [];
  let queue: (() => void)[] = [];
  const flush = () => { for (let i = 0; i < 1000 && queue.length; i++) { const q = queue; queue = []; for (const f of q) f(); } };
  const clock: SoloClock = {
    now: () => t,
    every: (fn, ms) => { const id = ++seq; jobs.push({ id, at: t + ms, every: ms, fn }); return id; },
    later: (fn, ms) => { const id = ++seq; jobs.push({ id, at: t + ms, every: 0, fn }); return id; },
    cancel: (id) => { jobs = jobs.filter((j) => j.id !== id); },
    defer: (fn) => { queue.push(fn); },
  };
  function advance(ms: number) {
    const end = t + ms;
    for (;;) {
      flush();
      const next = jobs.filter((j) => j.at <= end).sort((a, b) => a.at - b.at)[0];
      if (!next) break;
      t = next.at;
      if (next.every) next.at += next.every; else jobs = jobs.filter((j) => j !== next);
      next.fn();
    }
    t = end;
    flush();
  }
  return { clock, flush, advance, now: () => t };
}

function boot(q: string) {
  const c = fakeClock();
  const solo: Solo = createSolo(parseSolo(new URLSearchParams(q)), c.clock);
  const net: GameNet = createNet({
    socket: solo.socket, storage: null, now: c.now,
    later: (fn, ms) => c.clock.later(fn, ms), cancel: (id) => c.clock.cancel(id),
  });
  const got: S2C[] = [];
  for (const t of ['welcome', 'phase', 'intro', 'correct', 'snap', 'caught'] as const) net.on(t, (m) => got.push(m));
  void net.connect('');
  c.flush();
  net.send({ t: 'hello', role: 'student', name: SOLO_NAME, token: solo.token });
  c.flush();
  return { ...c, solo, net, got };
}

describe('solo host (T3-45)', () => {
  it('parses test options with safe defaults', () => {
    expect(parseSolo(new URLSearchParams(''))).toEqual({ chaser: true, floor: null, difficulty: 'easy', intro: true, teams: 4 });
    expect(parseSolo(new URLSearchParams('chaser=0&floor=2F&difficulty=hard&intro=0')))
      .toEqual({ chaser: false, floor: '2F', difficulty: 'hard', intro: false, teams: 4 });
    expect(parseSolo(new URLSearchParams('floor=9F&difficulty=x'))).toMatchObject({ floor: null, difficulty: 'easy' });
  });

  it('waiting screen → start → day cut → night, as one student of a class', () => {
    const b = boot('');
    const w = b.got.find((m) => m.t === 'welcome');
    expect(w).toMatchObject({ t: 'welcome', role: 'student', phase: 'lobby', difficulty: 'easy' });
    expect(b.solo.room.players.size).toBe(1);
    b.advance(SOLO_LOBBY_MS + 10);
    expect(b.got.some((m) => m.t === 'intro')).toBe(true);
    expect(b.got.some((m) => m.t === 'correct' && m.why === 'spawn' && m.f === '5F')).toBe(true);
    b.advance(RULES.INTRO_S * 1000 + 200);
    expect(b.solo.room.phase).toBe('playing');
    expect(b.got.some((m) => m.t === 'phase' && m.phase === 'playing')).toBe(true);
    expect(b.net.connected).toBe(true);
    expect(b.solo.room.chasers.size).toBe(1);
    // the client clock follows the in-tab server clock
    expect(Math.abs(b.net.serverTime()! - b.now())).toBeLessThan(NET.INTERP_MS);
  });

  it('floor=2F chaser=0: night already running at the stair front of that floor, no chaser', () => {
    const b = boot('?floor=2F&chaser=0');
    const w = b.got.find((m) => m.t === 'welcome');
    const at = stairFront('2F');
    expect(w).toMatchObject({ phase: 'playing', pos: { f: '2F', x: at.x, z: at.z } });
    expect(b.solo.room.chasers.size).toBe(0);
    b.advance(2000);
    expect(b.got.some((m) => m.t === 'snap' && m.f === '2F' && m.c === null)).toBe(true);
    // a pose from the client is accepted by the real move check (no correction)
    b.net.send({ t: 'pose', f: '2F', x: at.x + 0.3, z: at.z, yaw: 0, run: 0, crouch: 0 });
    b.advance(300);
    const p = [...b.solo.room.players.values()][0]!;
    expect(p.x).toBeCloseTo(at.x + 0.3, 1);
    expect(b.got.filter((m) => m.t === 'correct').length).toBe(0);
  });

  it('intro=0 with the chaser: night in the team classroom, chaser patrols and its difficulty is the URL one', () => {
    const b = boot('?intro=0&difficulty=normal');
    expect(b.got.find((m) => m.t === 'welcome')).toMatchObject({ phase: 'playing', difficulty: 'normal', pos: { f: '5F' } });
    const before = { ...[...b.solo.room.chasers.values()][0]!.pos };
    b.advance(5000);
    const after = [...b.solo.room.chasers.values()][0]!.pos;
    expect(Math.hypot(after.x - before.x, after.z - before.z)).toBeGreaterThan(0.5);
  });
});
