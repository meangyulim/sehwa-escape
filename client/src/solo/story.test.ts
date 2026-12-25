// '스토리만 보기'(T5-112): 차례가 규칙에 맞는지, 그리고 진짜 방(Room)에서 '다음'만 눌러 세 결말까지 가는지.
import { describe, expect, it } from 'vitest';
import { RULES } from '@sehwa/shared/constants';
import { getRoom } from '@sehwa/shared/layout';
import type { S2C } from '@sehwa/shared/protocol';
import { canAnswer, endingTier } from '@sehwa/shared/story';
import { LAYOUT, PUZZLES } from '../../../server/src/data';
import { createNet } from '../net';
import { createSolo, parseSolo, SOLO_NAME, type SoloClock } from './host';
import { before, endingOf, solvedFor, STEPS, storyOptions, tellStory, type Screen } from './story';
import type { BarActions, SceneInfo } from './storyBar';

/** Manual clock (as in host.test.ts): timers run on advance(), deferred calls on flush(). */
function fakeClock() {
  let t = 1_000_000, seq = 0, jobs: { id: number; at: number; every: number; fn: () => void }[] = [], queue: (() => void)[] = [];
  const flush = () => { for (let i = 0; i < 1000 && queue.length; i++) { const q = queue; queue = []; for (const f of q) f(); } };
  const add = (fn: () => void, ms: number, every: number) => { const id = ++seq; jobs.push({ id, at: t + ms, every, fn }); return id; };
  const clock: SoloClock = { now: () => t, every: (fn, ms) => add(fn, ms, ms), later: (fn, ms) => add(fn, ms, 0), cancel: (id) => { jobs = jobs.filter((j) => j.id !== id); }, defer: (fn) => { queue.push(fn); } };
  function advance(ms: number) {
    const end = t + ms;
    for (;;) {
      flush();
      const next = jobs.filter((j) => j.at <= end).sort((a, b) => a.at - b.at || a.id - b.id)[0];
      if (!next) break;
      t = next.at;
      if (next.every) next.at += next.every; else jobs = jobs.filter((j) => j !== next);
      next.fn();
    }
    t = end; flush();
  }
  return { clock, flush, advance };
}
/** 진짜 방과 진짜 연결, 흉내 낸 화면 */
function boot(q: string) {
  const c = fakeClock(), query = new URLSearchParams(q), solo = createSolo({ ...parseSolo(query), ...storyOptions(query) }, c.clock);
  const net = createNet({ socket: solo.socket, storage: null, now: c.clock.now, later: (fn, ms) => c.clock.later(fn, ms), cancel: (id) => c.clock.cancel(id) });
  const got: S2C[] = [], log: string[] = [], off = new AbortController();
  for (const t of ['correct', 'exitAsk', 'caught', 'end', 'teamStatus', 'story'] as const) net.on(t, (m) => got.push(m));
  void net.connect(''); c.flush(); net.send({ t: 'hello', role: 'student', name: SOLO_NAME, token: solo.token }); c.flush();
  let bar!: BarActions, scene: SceneInfo | null = null, ending = '', visiting = false, ready = false;
  const screen: Screen = {
    root: {} as HTMLElement, net: { signal: off.signal, connect: () => undefined, send: (m) => net.send(m), on: (t, h) => net.on(t, h) },
    night: { tell: { begin: () => { log.push('begin'); }, get ready() { return ready; }, clear: () => { log.push('clear'); visiting = false; }, get visiting() { return visiting; }, passed: () => { log.push('passed'); visiting = false; } }, puzzle: { showNotes: (s) => { log.push(`notes ${s}`); } } },
    player: { pitch: 0 }, input: { pressInteract: () => { net.send({ t: 'hide', spot: 'm45-hall-h1' }); } }, flow: { cutting: false, seek: (s) => { log.push(`seek ${s}`); } },
  };
  const stage = tellStory(solo, c.clock, query, (_root, _signal, a) => { bar = a; return { hide: () => { scene = null; }, cut: () => undefined, scene: (s) => { scene = s; }, ending: (k) => { ending = k; } }; });
  stage.ready(screen as never);
  const prog = () => solo.room.prog(1), me = () => [...solo.room.players.values()][0]!;
  return { ...c, solo, room: solo.room, got, log, bar, prog, me, open: () => { ready = true; c.advance(200); }, next: () => { bar.next(); c.advance(900); }, visit: (on: boolean) => { visiting = on; }, scene: () => scene, ending: () => ending };
}

describe('스토리만 보기 (T5-112)', () => {
  it('goes through every puzzle once, never before what it requires', () => {
    const all = before(STEPS.length - 1);
    expect([...all].sort()).toEqual(PUZZLES.map((p) => p.id).sort());
    for (const [i, id] of all.entries()) for (const r of PUZZLES.find((p) => p.id === id)!.requires ?? []) expect(all.slice(0, i)).toContain(r);
  });
  it('stands inside the room of the puzzle, near enough to see it', () => {
    for (const s of STEPS) {
      const p = PUZZLES.find((q) => q.id === s.puzzle), id = p ? (p.roomId === '@start' ? '3-1' : p.roomId) : s.id === 'start' ? '3-1' : s.id === 'door' ? '1f-door-main' : null;
      if (!id) continue;
      const r = getRoom(LAYOUT, id)!;
      expect(r.floor, s.id).toBe(s.f);
      expect(s.x > r.rect.x0 && s.x < r.rect.x1 && s.z > r.rect.z0 && s.z < r.rect.z1, s.id).toBe(true);
    }
  });
  it('the three endings are the ones the finale would choose', () => {
    expect(endingTier(solvedFor('low'))).toBe('low');
    expect(endingTier(solvedFor('mid'), false)).toBe('mid'); expect(canAnswer(solvedFor('full'))).toBe(true); expect(endingTier(solvedFor('full'), true)).toBe('full');
    expect(endingOf(new URLSearchParams('end=mid'))).toBe('mid'); expect(endingOf(new URLSearchParams('end=x'))).toBeNull();
    expect(storyOptions(new URLSearchParams('chaser=1&floor=2F'))).toEqual({ chaser: false, floor: null, difficulty: 'easy', intro: true });
  });

  it('next, next, … from the classroom to the front door and out with an answer: each scene starts from what was solved before it and solves its own', () => {
    const b = boot('');
    b.advance(4000); expect(b.room.phase).toBe('intro');
    b.advance(RULES.INTRO_S * 1000); expect(b.room.phase).toBe('playing'); expect(b.scene()).toBeNull();
    b.bar.next(); b.advance(500); expect(b.prog().solved).toEqual([]);      // 아직 어둡다: 눌러도 아무 일 없다
    b.open(); expect(b.scene()).toMatchObject({ n: 1, of: STEPS.length, back: false, letter: false });
    for (let n = 1; n < STEPS.length; n++) {
      b.next();
      const s = STEPS[n]!;
      expect(b.scene()).toMatchObject({ n: n + 1, back: true, letter: !!s.puzzle, door: s.id === 'door' });
      expect(b.prog().solved, s.id).toEqual([...before(n), ...(s.puzzle ? [s.puzzle] : [])]);
      expect({ f: b.me().f, x: b.me().x, z: b.me().z }).toEqual({ f: s.f, x: s.x, z: s.z });
    }
    // T5-125: every scene puts up its own page and nothing after it by itself; the hall waits for the visitor
    expect(b.got.flatMap((m) => (m.t === 'story' ? [m.id] : []))).toEqual(STEPS.flatMap((s) => (s.id === 'list' ? ['list'] : s.puzzle && s.puzzle !== 'p-4f-hall' ? [s.puzzle] : [])));
    expect(b.got.some((m) => m.t === 'exitAsk')).toBe(true); expect(b.got.some((m) => m.t === 'caught')).toBe(false);
    expect(b.room.chasers.size).toBe(0);
    b.solo.hub.message(b.me().sess!, JSON.stringify({ t: 'useExit', answer: true }), b.clock.now()); b.advance(100);
    expect(b.room.phase).toBe('ended'); expect(b.ending()).toBe('full');
  });
  it('back undoes the last scene; the door without the traces is the plain way out', () => {
    const b = boot(''); b.advance(4000 + RULES.INTRO_S * 1000); b.open();
    for (let n = 1; n < STEPS.length; n++) b.next();
    b.bar.back(); b.advance(900); expect(b.scene()).toMatchObject({ n: STEPS.length - 1 }); expect(b.prog().solved).toEqual([...before(STEPS.length - 2), 'p-6f-cafe']);
    b.bar.letter(); expect(b.log.at(-1)).toMatch(/^notes d\d$/);
    b.next(); b.bar.low(); b.advance(200);
    expect(b.room.phase).toBe('ended'); expect(b.ending()).toBe('low'); expect(b.prog()).toMatchObject({ escapedRank: 1, solved: solvedFor('low') }); expect(b.prog().answered).toBeUndefined();
  });
  it('two quick presses are one, and time never runs out while reading', () => {
    const b = boot(''); b.advance(4000 + RULES.INTRO_S * 1000); b.open();
    b.bar.next(); b.advance(120); b.bar.next(); b.advance(900); expect(b.scene()).toMatchObject({ n: 2 });
    b.advance(RULES.GAME_MIN * 60_000 * 2); expect(b.room.phase).toBe('playing');
  });
  it('&end=…: straight to that ending', () => {
    for (const k of ['low', 'mid', 'full'] as const) { const b = boot(`end=${k}`); expect(b.room.phase).toBe('playing'); b.open(); b.advance(1500); expect(b.room.phase).toBe('ended'); expect(b.ending()).toBe(k); }
  });
  it('the hall: she comes for one look while I am behind the curtain, catches nobody and is gone; next skips it', () => {
    const b = boot(''); b.advance(4000 + RULES.INTRO_S * 1000); b.open();
    for (let n = 1; n <= 3; n++) b.next();
    expect(STEPS[3]!.id).toBe('p-4f-hall'); b.visit(true); b.advance(4500);
    expect(b.me().state).toBe('hidden'); expect(b.room.chasers.size).toBe(1);
    const spot = LAYOUT.floors.flatMap((f) => f.hideSpots).find((h) => h.id === 'm45-hall-h1')!; expect(Math.hypot(spot.pos.x - 1.74, spot.pos.z + 20.6)).toBeLessThan(spot.reach!);
    let inside = false;
    for (let i = 0; i < 120 && b.room.chasers.size; i++) { b.advance(500); const c = [...b.room.chasers.values()][0]; if (c && c.pos.z < -7.5) inside = true; }
    expect(inside).toBe(true); expect(b.room.chasers.size).toBe(0); expect(b.solo.guest).toBe(false); expect(b.me().state).toBe('hidden'); expect(b.got.some((m) => m.t === 'caught')).toBe(false);
    b.advance(1000); expect(b.got.filter((m) => m.t === 'story').at(-1)).toMatchObject({ id: 'p-4f-hall' });
    // 커튼 뒤에서 바로 다음 장면으로 넘어가도 현관을 나갈 수 있다
    for (let n = 4; n < STEPS.length; n++) { b.visit(false); b.next(); expect(b.me().state).toBe('free'); }
    b.solo.hub.message(b.me().sess!, JSON.stringify({ t: 'useExit', answer: false }), b.clock.now()); b.advance(100); expect(b.ending()).toBe('mid');
  });
});
