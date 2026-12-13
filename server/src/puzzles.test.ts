import { describe, expect, it } from 'vitest';
import { RULES, SCORE } from '@sehwa/shared/constants';
import type { PuzzleDef } from '@sehwa/shared/types';
import { PUZZLES, START_ROOMS } from './data';
import {
  applySolve, clueRoomId, escapeScore, exitVerdict, failNoise, freshProg, judge, judgeCode, keyCount, openVerdict, pickVariant, puzzleRoomId, puzzleScore,
} from './puzzles';
import { startClue } from './variant';

const byId = (id: string) => PUZZLES.find((p) => p.id === id)!;
const LOCKER = byId('p-5f-locker');

describe('puzzles (T4-1a)', () => {
  it('@start room = that team classroom; clue room falls back to the puzzle room', () => {
    expect(START_ROOMS).toEqual(['3-1', '3-2', '3-3', '3-4', '3-5', '3-6']);
    expect(puzzleRoomId(LOCKER, 3, START_ROOMS)).toBe('3-3');
    expect(clueRoomId(LOCKER, 3, START_ROOMS)).toBe('3-3');
    expect(clueRoomId(byId('p-4f-piano'), 1, START_ROOMS)).toBe('4f-council');
    expect(puzzleRoomId(LOCKER, 9, START_ROOMS)).toBeUndefined();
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
    expect(judge(byId('p-4f-piano'), { answer: ['미'], clue: '' }, ['미'])).toBe(false);   // sequence 엔진은 T4-1
  });

  it('open verdict: solved / engine missing / requires', () => {
    const g = freshProg();
    expect(openVerdict(LOCKER, g)).toBe('ok');
    expect(openVerdict(byId('p-4f-piano'), g)).toBe('engine');
    expect(openVerdict(byId('p-2f-keybox'), g)).toBe('locked');
    expect(openVerdict(byId('p-2f-keybox'), { ...g, solved: ['p-2f-pc'] })).toBe('ok');
    expect(openVerdict(LOCKER, applySolve(g, LOCKER))).toBe('solved');
  });

  it('applySolve: team gets key, item and note once, in order; input untouched', () => {
    const g = freshProg();
    const a = applySolve(g, LOCKER);
    expect(g).toEqual(freshProg());
    expect(a).toEqual({ solved: [LOCKER.id], keys: [], items: ['flashlight'], notes: ['n1'], escapedRank: null });
    const b = applySolve(applySolve(a, byId('p-2f-keybox')), LOCKER);
    expect(b).toEqual({ solved: [LOCKER.id, 'p-2f-keybox'], keys: ['B'], items: ['flashlight'], notes: ['n1', 'n4'], escapedRank: null });
  });

  it('score = SCORE.PUZZLE + reward.score', () => {
    expect(puzzleScore(LOCKER)).toBe(SCORE.PUZZLE + 50);
    expect(puzzleScore(byId('p-4f-piano'))).toBe(SCORE.PUZZLE);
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
