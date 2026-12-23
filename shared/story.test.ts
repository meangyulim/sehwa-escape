import { describe, expect, it } from 'vitest';
import puzzlesJson from '../data/puzzles.json';
import storyJson from '../data/story.json';
import notesJson from '../data/notes.json';
import { DUTY_LOG, GUIDE_TRACE, ONE_MORE, TRACES, canAnswer, endingTier, oneMore } from './story';
import type { PuzzleDef } from './types';

const PUZZLES = (puzzlesJson as unknown as { puzzles: PuzzleDef[] }).puzzles;
const byId = (id: string) => PUZZLES.find((p) => p.id === id)!;
const REQUIRED = PUZZLES.filter((p) => ['first', 'A', 'B', 'C'].includes(p.memoLine!)).map((p) => p.id);

describe('one more (T5-102): who learns what', () => {
  it('the traces and the duty log are places nobody has to solve', () => {
    for (const id of [...TRACES, DUTY_LOG]) { expect(byId(id), id).toBeTruthy(); expect(REQUIRED).not.toContain(id); }
  });
  it('ending: keys only → low, the log or a trace left unanswered → mid, one trace and an answer → full', () => {
    expect(endingTier(REQUIRED)).toBe('low');
    expect(endingTier([...REQUIRED, DUTY_LOG])).toBe('mid');
    expect(endingTier([...REQUIRED, TRACES[0]])).toBe('mid');
    expect(endingTier([...REQUIRED, TRACES[0], TRACES[2]])).toBe('mid');            // 대답하지 않고 나갔다
    for (const id of TRACES) { expect(endingTier([...REQUIRED, id], true)).toBe('full'); expect(canAnswer([id])).toBe(true); }
    expect(endingTier(REQUIRED, true)).toBe('low'); expect(endingTier([...REQUIRED, DUTY_LOG], true)).toBe('mid');
    expect(canAnswer([])).toBe(false); expect(canAnswer([...REQUIRED, DUTY_LOG])).toBe(false);
  });
  it('three keys: the memo offers one more place, on the floor of the front door, unless the night is nearly over (T5-103)', () => {
    const guide = byId(GUIDE_TRACE);
    expect(TRACES as readonly string[]).toContain(GUIDE_TRACE); expect(guide.roomId.startsWith('1f-')).toBe(true); expect(guide.kind).not.toBe('quiz'); expect(guide.requires ?? []).toEqual([]);
    expect(storyJson.oneMore.where).toContain('도서관');
    expect(oneMore(REQUIRED, 2, Infinity)).toBeNull();
    expect(oneMore(REQUIRED, 3, ONE_MORE.MIN_S)).toBe('find'); expect(oneMore(REQUIRED, 3, ONE_MORE.MIN_S - 1)).toBeNull();
    expect(oneMore(REQUIRED, 3, ONE_MORE.MIN_S - 1, true)).toBe('find'); expect(oneMore(REQUIRED, 3, ONE_MORE.KEEP_S - 1, true)).toBeNull();
    expect(oneMore([...REQUIRED, TRACES[2]], 3, 10)).toBe('found');
    expect(JSON.stringify(storyJson)).not.toContain('진엔딩');
  });
  it('the required route alone tells the whole night: a paper from every step, six of the seven diary pages', () => {
    for (const id of REQUIRED) expect((storyJson.papers as Record<string, unknown[]>)[id]?.length, id).toBeGreaterThan(0);
    const pages = storyJson.diary.filter((d) => REQUIRED.includes(d.from));
    expect(pages.map((d) => d.id)).toEqual(['d1', 'd2', 'd3', 'd4', 'd6', 'd7']);
    for (const id of ['A', 'B', 'C'] as const) expect(PUZZLES.some((p) => p.reward.key === id && REQUIRED.includes(p.id))).toBe(true);
  });
  it('the story file gives away no answer', () => {
    const txt = JSON.stringify({ ...storyJson, _note: '' }) + JSON.stringify(notesJson);
    for (const p of PUZZLES) for (const v of p.variants ?? []) {
      if (typeof v.answer === 'string') expect(txt, p.id).not.toContain(v.answer);
      expect(txt, p.id).not.toContain(v.clue);
    }
  });
});
