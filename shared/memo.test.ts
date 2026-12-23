// 할 일 메모 계약(T4-0 ⑤~⑧, GDD 8절, Q-12) — 순수 함수 memoView 와 데이터(puzzles.json goal·memoLine ↔ lines.startBoard)
import { describe, expect, it } from 'vitest';
import puzzlesJson from '../data/puzzles.json';
import linesJson from '../data/lines.json';
import { keyLineOrder, nextAfter, memoSkeleton, memoView, startRoomOf, stepRooms, type MemoTeam } from './memo';
import { STYLE_GYM, STYLE_MASK, type S2C, type TeamStatus } from './protocol';
import type { PuzzleDef } from './types';

const PUZZLES = (puzzlesJson as unknown as { puzzles: PuzzleDef[] }).puzzles;
const BOARD = (linesJson as unknown as { startBoard: { routes: string[]; spare: string } }).startBoard;
const SKEL = memoSkeleton(PUZZLES);
const team = (n: number, solved: string[] = [], keys: string[] = [], extra: Partial<MemoTeam> = {}): MemoTeam => ({ team: n, solved, keys, ...extra });
/** goal = '메모 낱말 — 단서 자리'(T5-46): 칠판 경로 낱말과 비교하는 것은 앞부분 */
const head = (g: string) => g.split(' — ')[0]!;
const nowGoal = (t: MemoTeam) => { const v = memoView(t, SKEL).now; return v?.kind === 'row' ? head(v.row.goal) : v?.kind ?? null; };

describe('memo data (puzzles.json goal·memoLine, Q-12)', () => {
  it('every puzzle has goal and memoLine, so the skeleton covers them all', () => {
    for (const p of PUZZLES) {
      expect(p.goal, p.id).toBeTruthy();
      expect(['first', 'A', 'B', 'C', 'spare', 'extra']).toContain(p.memoLine);
    }
    expect(SKEL.map((s) => s.id)).toEqual(PUZZLES.map((p) => p.id));
  });
  it('the skeleton carries no answers or clues (safe to send in welcome)', () => {
    const txt = JSON.stringify(SKEL);
    for (const p of PUZZLES) for (const v of p.variants ?? []) expect(txt).not.toContain(v.clue);
    for (const s of SKEL) expect(Object.keys(s).sort()).toEqual(expect.arrayContaining(['goal', 'id', 'line']));
    for (const s of SKEL) for (const k of Object.keys(s)) expect(['id', 'line', 'goal', 'key', 'note', 'kind', 'title', 'clueName', 'room', 'clueRoom', 'syncRooms', 'requires', 'tip', 'held']).toContain(k);
  });
  it('A·B·C first-step goals are the route words of the start board, word for word', () => {
    const first = (l: string) => head(SKEL.find((s) => s.line === l)!.goal);
    expect(BOARD.routes[0]!.split(' → ')).toEqual([first('A'), first('B'), first('C')]);
  });
});

describe('stations (T4-2-1)', () => {
  it('startRoomOf matches puzzles.json startRooms and every step has kind/title/room', () => {
    const start = (puzzlesJson as unknown as { startRooms: string[] }).startRooms;
    start.forEach((r, i) => expect(startRoomOf(i + 1)).toBe(r));
    for (const s of SKEL) { expect(s.kind && s.title && s.room, s.id).toBeTruthy(); }
    expect(stepRooms(SKEL.find((s) => s.id === 'p-5f-locker')!, 3)).toEqual({ puzzle: ['3-3'], clue: '3-3' });
    expect(stepRooms(SKEL.find((s) => s.id === 'p-3f-switch')!, 1).puzzle).toEqual(['2-3', '1-5']);
  });
});

describe('memoView (GDD 8절 할 일 메모)', () => {
  it('teams 1·2·3 (and 4·5·6) list key lines in the order of startBoard.routes', () => {
    for (let n = 1; n <= 6; n++) {
      const rows = memoView(team(n), SKEL).rows.filter((r) => r.line === 'A' || r.line === 'B' || r.line === 'C');
      expect(rows.map((r) => head(r.goal)), `team ${n}`).toEqual(BOARD.routes[(n - 1) % 3]!.split(' → '));
      expect(rows.map((r) => r.line)).toEqual(keyLineOrder(n));
    }
    expect(keyLineOrder(0)).toEqual(['C', 'A', 'B']);   // 조 미정도 터지지 않음
  });
  it('rows: first → key lines → spare; extra only after solving', () => {
    const v = memoView(team(1), SKEL);
    expect(v.rows.map((r) => r.line)).toEqual(['first', 'A', 'B', 'C', 'spare']);
    expect(v.rows.some((r) => r.line === 'extra')).toBe(false);
    const w = memoView(team(1, ['p-6f-cafe']), SKEL);
    const ex = w.rows.filter((r) => r.line === 'extra');
    expect(ex).toHaveLength(1);
    expect(ex[0]).toMatchObject({ id: 'p-6f-cafe', done: true });
    expect(memoView(team(1, ['p-6f-cafe', 'p-1f-library']), SKEL).rows.filter((r) => r.line === 'extra').map((r) => r.id))
      .toEqual(['p-1f-library', 'p-6f-cafe']);   // 파일 순서
  });
  it('now: first line until the locker is solved, then the first key line of that team', () => {
    expect(nowGoal(team(1))).toBe(head(SKEL.find((s) => s.line === 'first')!.goal));
    expect(nowGoal(team(1, ['p-5f-locker']))).toBe('4층 음악실 피아노');
    expect(nowGoal(team(2, ['p-5f-locker']))).toBe('3층 2-3반 스위치');
    expect(nowGoal(team(6, ['p-5f-locker']))).toBe('2층 학생식당 식판');
    // 권유지 강제가 아니다: 다른 줄을 먼저 끝내면 다음 끝나지 않은 줄로
    expect(nowGoal(team(1, ['p-5f-locker', 'p-4f-piano', 'p-4f-hall'], ['A']))).toBe('3층 2-3반 스위치');
  });
  it('every key line is two steps (T5-102): 1/2 → 2/2 → ✓ and fills its key', () => {
    for (const l of ['A', 'B', 'C']) expect(SKEL.filter((s) => s.line === l), l).toHaveLength(2);
    const b = (solved: string[], keys: string[] = []) => memoView(team(2, solved, keys), SKEL).rows.find((r) => r.line === 'B')!;
    expect(b([])).toMatchObject({ step: 1, total: 2, done: false, goal: '3층 2-3반 스위치 — 1-5반과 동시에', key: 'B', keyGot: false });
    expect(b(['p-3f-switch'])).toMatchObject({ step: 2, total: 2, done: false, id: 'p-2f-keybox' });
    expect(b(['p-3f-switch', 'p-2f-keybox'], ['B'])).toMatchObject({ step: 2, total: 2, done: true, keyGot: true });
  });
  it('spare line: board hint before its first step, then the next step', () => {
    const s = (solved: string[]) => memoView(team(1, solved), SKEL).rows.find((r) => r.line === 'spare')!;
    expect(s([]).hint).toBe(true);
    expect(s(['p-b1-circuit'])).toMatchObject({ step: 2, total: 2, goal: '지하 지구과학실 암석 표본 상자 — 세 문제 풀기', key: 'BONUS' });
    expect(s(['p-b1-circuit']).hint).toBeUndefined();
    expect(s(['p-b1-circuit', 'p-b1-earth'])).toMatchObject({ done: true });
    // 여벌 줄은 '지금 할 일'에 오지 않는다
    expect(nowGoal(team(1, ['p-5f-locker', 'p-4f-piano', 'p-4f-hall', 'p-3f-switch', 'p-2f-keybox'], ['A', 'B']))).toBe('2층 학생식당 식판');
  });
  it('three keys (BONUS counts) → exitNow and head ready; escapedRank → head ✓', () => {
    const v = memoView(team(3, ['p-5f-locker', 'p-4f-piano', 'p-b1-circuit', 'p-b1-earth'], ['A', 'BONUS']), SKEL);
    expect(v.now).toMatchObject({ kind: 'row' });
    expect(v.head).toEqual({ keys: 2, ready: false, escaped: false });
    const w = memoView(team(3, [], ['A', 'B', 'BONUS']), SKEL);
    expect(w.now).toEqual({ kind: 'exit' });
    expect(w.head).toEqual({ keys: 3, ready: true, escaped: false });
    expect(memoView(team(3, [], ['A', 'B', 'C'], { escapedRank: 1 }), SKEL).head.escaped).toBe(true);
  });
  it('notes n/max: TeamStatus.notes when present, else derived from solved', () => {
    expect(memoView(team(1), SKEL).notes).toEqual({ n: 0, max: 7 });
    expect(memoView(team(1, ['p-5f-locker', 'p-1f-indicator']), SKEL).notes).toEqual({ n: 1, max: 7 });
    expect(memoView(team(1, [], [], { notes: ['n1', 'n5'] }), SKEL).notes.n).toBe(2);
  });
  it('same input → same output, and a TeamStatus fits MemoTeam as is', () => {
    const st: TeamStatus = { team: 4, keys: ['A'], solved: ['p-5f-locker', 'p-4f-piano'], score: 0, escapedRank: null, items: ['flashlight'], notes: ['n1', 'n2'] };
    expect(memoView(st, SKEL)).toEqual(memoView({ ...st }, SKEL));
  });
});

describe('T4-0 protocol additions', () => {
  it('welcome.memo carries the skeleton; caught.clue (self only); team items/notes', () => {
    const w: S2C = { t: 'welcome', you: 1, role: 'student', token: 't', room: '1234', phase: 'playing', players: [], endsAt: 0, pos: null, teams: 6, memo: SKEL };
    const c: S2C = { t: 'caught', id: 1, line: '', releaseAt: 0, clue: '교무실 달력: 9일과 17일에 동그라미' };
    expect(w.t === 'welcome' && w.memo?.length).toBe(PUZZLES.length);
    expect(c.t === 'caught' && c.clue).toBeTruthy();
  });
  it('PuzzleDef.lead rides on puzzleResult.reward.lead (P-25)', () => {
    const withLead = PUZZLES.filter((p) => p.lead !== undefined);
    expect(withLead.length).toBeGreaterThan(0);
    for (const p of withLead) expect(typeof p.lead === 'string' && p.lead.length > 0, p.id).toBe(true);
    const r: S2C = { t: 'puzzleResult', id: withLead[0]!.id, ok: true, reward: { item: 'flashlight', lead: withLead[0]!.lead } };
    expect(r.t === 'puzzleResult' && r.reward?.lead).toBe(withLead[0]!.lead);
  });
  it('STYLE_GYM sits outside STYLE_MASK (not counted as a style)', () => {
    expect(STYLE_GYM & STYLE_MASK).toBe(0);
    expect(STYLE_GYM & (STYLE_GYM - 1)).toBe(0);
  });
});

describe('next hint at the end of a note (T5-95)', () => {
  const next = (t: number, solved: string[], id: string) => { const x = nextAfter(t, solved, SKEL, id); return x?.kind === 'step' ? x.step.id : x?.kind ?? null; };
  const LOCK = 'p-5f-locker', A = ['p-4f-piano', 'p-4f-hall'], B = ['p-3f-switch', 'p-2f-keybox'], C = ['p-2f-tray', 'p-1f-indicator'];
  it('the first note points to the first stop of that team’s own board route', () => {
    expect([1, 2, 3, 4, 5, 6].map((t) => next(t, [LOCK], LOCK))).toEqual([A[0], B[0], C[0], A[0], B[0], C[0]]);
    expect(next(1, [], LOCK)).toBe(A[0]);                                            // teamStatus 보다 puzzleResult 가 먼저 온다
  });
  it('the whole route of each team is chained, ending at the front door', () => {
    for (const [t, order] of [[1, [...A, ...B, ...C]], [2, [...B, ...C, ...A]], [3, [...C, ...A, ...B]]] as const) {
      const done = [LOCK]; let at = LOCK;
      for (const id of order) { expect(next(t, done, at), `${t} ${at}`).toBe(id); done.push(id); at = id; }
      expect(next(t, done, at)).toBe('exit');
      expect(next(t, done, LOCK)).toBe(order[0]);                                 // 나중에 다시 읽어도 그 쪽지의 말은 그대로
    }
  });
  it('off the route: same line first, then whatever is still open; spare and extra too', () => {
    expect(next(1, [LOCK, B[0]!], B[0]!)).toBe(B[1]);
    expect(next(1, [LOCK, ...B], B[1]!)).toBe(A[0]);
    expect(next(1, ['p-b1-circuit'], 'p-b1-circuit')).toBe('p-b1-earth');
    expect(next(1, [LOCK, ...A, 'p-1f-library'], 'p-1f-library')).toBe(B[0]);
    expect(next(1, [LOCK, ...A, ...B, 'p-b1-circuit', 'p-b1-earth'], 'p-b1-earth')).toBe('exit');   // BONUS 로 셋
  });
  it('tips give away no answer or clue text', () => {
    for (const p of PUZZLES) if (p.tip) for (const v of p.variants ?? []) { expect(p.tip).not.toContain(String(v.answer)); expect(p.tip).not.toContain(v.clue); }
  });
});
