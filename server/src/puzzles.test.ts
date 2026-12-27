import { describe, expect, it } from 'vitest';
import { RULES, SCORE } from '@sehwa/shared/constants';
import type { PuzzleDef } from '@sehwa/shared/types';
import type { QuizItem } from '@sehwa/shared/types';
import { PUZZLES, QUIZ, START_ROOMS } from './data';
import {
  applySolve, clueRoomId, escapeScore, exitVerdict, failNoise, freshProg, judge, judgeCode, judgeQuiz, judgeSequence, holdsClue, keyCount, openVerdict, pickQuiz, pickVariant,
  puzzleRoomId, puzzleRooms, puzzleScore, syncStep, expiredSyncWaits,
} from './puzzles';
import { startClue } from './variant';

const byId = (id: string) => PUZZLES.find((p) => p.id === id)!;
const LOCKER = byId('p-5f-locker');

describe('puzzles (T4-1a)', () => {
  it('@start room = that team classroom; clue room falls back to the puzzle room', () => {
    expect(START_ROOMS).toEqual(Array.from({ length: RULES.MAX_TEAMS }, (_, i) => `3-${i + 1}`));
    expect(puzzleRoomId(LOCKER, 3, START_ROOMS)).toBe('3-3');
    expect(clueRoomId(LOCKER, 3, START_ROOMS)).toBe('3-3');
    expect(clueRoomId(byId('p-4f-piano'), 1, START_ROOMS)).toBe('4f-council');
    expect(puzzleRoomId(LOCKER, 11, START_ROOMS)).toBe('3-1');      // 열한 번째 방은 다시 첫 교실(T5-143)
  });

  it('variant pick matches the clue the start signal sends', () => {
    for (const team of [1, 2, 3, 4, 5, 6]) expect(pickVariant(LOCKER, '1234', team)!.clue).toBe(startClue(PUZZLES, '1234', team));
    expect(pickVariant(byId('p-3f-switch'), '1234', 1)).toBeUndefined();
  });

  it('code judge: exact string, spaces ignored, wrong types refused', () => {
    const v = { answer: '0723', clue: '' };
    expect(judgeCode('0723', v)).toBe(true);
    expect(judgeCode(' 07 23 ', v)).toBe(true);
    expect(judgeCode('723', v)).toBe(false);
    expect(judgeCode(['0723'], v)).toBe(false);
    expect(judgeCode(723, v)).toBe(false);
    expect(judgeCode('0723', undefined)).toBe(false);
    expect(judge(byId('p-4f-piano'), { answer: ['미'], clue: '' }, '미')).toBe(false);      // sequence 에 문자열
  });

  it('open verdict: solved / requires (all four kinds have an engine, T4-1)', () => {
    const g = freshProg();
    expect(openVerdict(LOCKER, g)).toBe('ok');
    expect(openVerdict(byId('p-4f-piano'), g)).toBe('locked');
    expect(openVerdict(byId('p-1f-indicator'), g)).toBe('locked');
    expect(openVerdict(byId('p-1f-indicator'), { ...g, solved: ['p-2f-tray'] })).toBe('ok');
    expect(openVerdict(byId('p-b1-circuit'), g)).toBe('ok');
    expect(openVerdict(byId('p-3f-switch'), { ...g, solved: [LOCKER.id] })).toBe('ok');
    expect(openVerdict(byId('p-2f-keybox'), g)).toBe('locked');
    expect(openVerdict(byId('p-2f-keybox'), { ...g, solved: ['p-3f-switch'] })).toBe('ok');
    expect(openVerdict(LOCKER, applySolve(g, LOCKER))).toBe('solved');
  });

  it('applySolve: team gets key, item and note once, in order; input untouched', () => {
    const g = freshProg();
    const a = applySolve(g, LOCKER);
    expect(g).toEqual(freshProg());
    expect(a).toEqual({ solved: [LOCKER.id], keys: [], items: ['flashlight'], notes: ['n1'], clues: [], escapedRank: null });
    const b = applySolve(applySolve(a, byId('p-2f-keybox')), LOCKER);
    expect(b).toEqual({ solved: [LOCKER.id, 'p-2f-keybox'], keys: ['B'], items: ['flashlight'], notes: ['n1', 'n4'], clues: [], escapedRank: null });
  });

  it('score = SCORE.PUZZLE + reward.score', () => {
    expect(puzzleScore(LOCKER)).toBe(SCORE.PUZZLE + 50);
    expect(puzzleScore(byId('p-4f-hall'))).toBe(SCORE.PUZZLE);
  });

  it('a held clue paper (T5-102) is in hand once the puzzle that gives it is solved', () => {
    const g = freshProg();
    expect(holdsClue(byId('p-4f-hall'), g)).toBe(false);
    expect(holdsClue(byId('p-4f-hall'), { ...g, solved: ['p-4f-piano'] })).toBe(true);
    expect(holdsClue(byId('p-4f-piano'), { ...g, solved: ['p-5f-locker'] })).toBe(false);      // 벽에 붙은 단서는 그 방에서만
    for (const p of PUZZLES) if (p.clueHeld) expect(p.requires, p.id).toContain(p.clueHeld);
  });

  it('fail noise every QUIZ_FAILS_TO_NOISE-th wrong try', () => {
    const k = RULES.QUIZ_FAILS_TO_NOISE;
    expect([1, k - 1, k, k + 1, 2 * k].map(failNoise)).toEqual([false, false, true, false, true]);
    expect(failNoise(0)).toBe(false);
  });

  it('exit verdict: keys (BONUS counts, duplicates do not), majority, already out', () => {
    const g = { ...freshProg(), keys: ['A', 'B'] } as ReturnType<typeof freshProg>;
    expect(exitVerdict(g, 1, 1)).toBe('keys');
    const k3 = { ...g, keys: ['A', 'B', 'BONUS'] } as typeof g;
    expect(keyCount(['A', 'A', 'B'])).toBe(2);
    expect(exitVerdict(k3, 4, 2)).toBe('majority');
    expect(exitVerdict(k3, 4, 3)).toBe('ok');
    expect(exitVerdict(k3, 1, 1)).toBe('ok');
    expect(exitVerdict({ ...k3, escapedRank: 1 }, 1, 1)).toBe('done');
  });

  it('escape score by rank, clamped to the table', () => {
    expect(escapeScore(1)).toBe(SCORE.ESCAPE[0]);
    expect(escapeScore(99)).toBe(SCORE.ESCAPE[SCORE.ESCAPE.length - 1]);
  });

  it('every code puzzle answer is accepted by its own judge (data sanity)', () => {
    for (const p of PUZZLES.filter((q): q is PuzzleDef => q.kind === 'code')) {
      for (const v of p.variants ?? []) expect(judge(p, v, v.answer)).toBe(true);
    }
  });
});

describe('puzzle engines (T4-1)', () => {
  const PIANO = byId('p-4f-piano'), PC = byId('p-2f-pc'), EARTH = byId('p-b1-earth'), SWITCH = byId('p-3f-switch');

  it('sequence judge: same length, order and labels (spaces trimmed); wrong types refused', () => {
    const v = { answer: ['미', '도', '레', '솔'], clue: '' };
    expect(judgeSequence(['미', '도', '레', '솔'], v)).toBe(true);
    expect(judgeSequence([' 미', '도 ', '레', '솔'], v)).toBe(true);
    expect(judgeSequence(['도', '미', '레', '솔'], v)).toBe(false);
    expect(judgeSequence(['미', '도', '레'], v)).toBe(false);
    expect(judgeSequence(['미', '도', '레', '솔', '솔'], v)).toBe(false);
    expect(judgeSequence([1, 2, 3, 4], v)).toBe(false);
    expect(judgeSequence('미도레솔', v)).toBe(false);
    expect(judgeSequence(['미', '도', '레', '솔'], { answer: '1234', clue: '' })).toBe(false);
    expect(judge(PIANO, v, ['미', '도', '레', '솔'])).toBe(true);
  });

  it('every sequence answer uses only its options and passes its own judge (data sanity)', () => {
    for (const p of PUZZLES.filter((q) => q.kind === 'sequence')) {
      for (const v of p.variants ?? []) {
        expect((v.answer as string[]).every((a) => p.options!.includes(a))).toBe(true);
        expect(judge(p, v, v.answer)).toBe(true);
      }
    }
  });

  it('quiz pick: tag filter, quizCount, deterministic per (room, team, puzzle), differs between teams', () => {
    const a = pickQuiz(PC, QUIZ, '1234', 1);
    expect(a).toHaveLength(PC.quizCount!);
    expect(pickQuiz(PC, QUIZ, '1234', 1)).toEqual(a);
    expect(new Set(a.map((q) => q.id)).size).toBe(a.length);
    const e = pickQuiz(EARTH, QUIZ, '1234', 2);
    expect(e.every((q) => q.tags.includes('earth'))).toBe(true);
    const sets = new Set([1, 2, 3, 4, 5, 6].map((t) => pickQuiz(PC, QUIZ, '1234', t).map((q) => q.id).join()));
    expect(sets.size).toBeGreaterThan(1);
    expect(pickQuiz({ ...PC, quizCount: 9999 }, QUIZ, '1', 1)).toHaveLength(QUIZ.filter((q) => q.tags.includes('mixed')).length);
    expect(pickQuiz(PC, QUIZ, '1', 1).length).toBeLessThanOrEqual(QUIZ.length);
    expect(QUIZ.every((q) => q.answer >= 0 && q.answer < q.choices.length)).toBe(true);
  });

  it('quiz judge: every chosen index right, same count; no questions → never solved', () => {
    const items: QuizItem[] = [
      { id: 'x', tags: [], q: '', choices: ['a', 'b'], answer: 1 },
      { id: 'y', tags: [], q: '', choices: ['a', 'b', 'c'], answer: 2 },
    ];
    expect(judgeQuiz([1, 2], items)).toBe(true);
    expect(judgeQuiz([1, 1], items)).toBe(false);
    expect(judgeQuiz([1], items)).toBe(false);
    expect(judgeQuiz(['1', '2'], items)).toBe(false);
    expect(judgeQuiz('12', items)).toBe(false);
    expect(judgeQuiz([], [])).toBe(false);
    expect(judge(PC, undefined, [1, 2], items)).toBe(true);
    expect(judge(PC, undefined, [1, 2])).toBe(false);
  });

  it('sync: rooms = syncRoomIds; two different students in both rooms within the window', () => {
    const rooms = puzzleRooms(SWITCH, 1, START_ROOMS);
    expect(rooms).toEqual(['2-3', '1-5']);
    expect(puzzleRooms(LOCKER, 2, START_ROOMS)).toEqual(['3-2']);
    expect(judge(SWITCH, undefined, 'anything')).toBe(false);                 // puzzleTry 로는 못 품
    const W = 3000;
    let r = syncStep({}, rooms, '2-3', 7, 1000, W);
    expect(r.done).toBeNull();
    r = syncStep(r.state, rooms, '1-5', 7, 1500, W);                             // 같은 학생은 안 됨
    expect(r.done).toBeNull();
    r = syncStep(r.state, rooms, '1-5', 8, 1000 + W, W);                         // 창 끝(포함)
    expect(r.done).toEqual([8, 7]);
    expect(r.state).toEqual({});
    // 창이 지나면 처음부터
    r = syncStep({}, rooms, '2-3', 7, 0, W);
    r = syncStep(r.state, rooms, '1-5', 8, W + 1, W);
    expect(r.done).toBeNull();
    expect(Object.keys(r.state)).toEqual(['1-5']);
    // 다시 누르면 시각이 새로
    r = syncStep(r.state, rooms, '2-3', 7, W + 2, W);
    expect(r.done).toEqual([7, 8]);
    // 다른 방 id 는 무시
    const s0 = { '2-3': { pid: 1, at: 0 } };
    expect(syncStep(s0, rooms, '3-1', 2, 10, W)).toEqual({ state: s0, done: null });
  });

  it('syncStep solo (Q-16 ②, T4-10): the only connected teammate solves with one press; not solo still needs two students', () => {
    const rooms = puzzleRooms(SWITCH, 1, START_ROOMS);
    expect(syncStep({}, rooms, '1-5', 7, 0, 3000, true)).toEqual({ state: {}, done: [7] });
    expect(syncStep({}, rooms, '3-1', 7, 0, 3000, true)).toEqual({ state: {}, done: null });   // 다른 방은 혼자여도 무시
    expect(syncStep({}, rooms, '1-5', 7, 0, 3000, false).done).toBeNull();
  });

  it('expiredSyncWaits (T4-1b): keys past until (strict), the window end itself is still live', () => {
    const w = new Map([
      ['1|p-3f-switch', { team: 1, puzzle: 'p-3f-switch', until: 4000 }],
      ['2|p-3f-switch', { team: 2, puzzle: 'p-3f-switch', until: 5000 }],
    ]);
    expect(expiredSyncWaits(w, 4000)).toEqual([]);
    expect(expiredSyncWaits(w, 4001)).toEqual(['1|p-3f-switch']);
    expect(expiredSyncWaits(w, 9000)).toEqual(['1|p-3f-switch', '2|p-3f-switch']);
    expect(expiredSyncWaits(new Map(), 9000)).toEqual([]);
  });
});
