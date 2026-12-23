import { describe, expect, it } from 'vitest';
import puzzlesJson from '../data/puzzles.json';
import storyJson from '../data/story.json';
import notesJson from '../data/notes.json';
import { DUTY_LOG, TRACES, canAnswer, endingTier } from './story';
import type { PuzzleDef } from './types';

const PUZZLES = (puzzlesJson as unknown as { puzzles: PuzzleDef[] }).puzzles;
const byId = (id: string) => PUZZLES.find((p) => p.id === id)!;
const REQUIRED = PUZZLES.filter((p) => ['first', 'A', 'B', 'C'].includes(p.memoLine!)).map((p) => p.id);

describe('one more (T5-102): who learns what', () => {
  it('the traces and the duty log are places nobody has to solve', () => {
    for (const id of [...TRACES, DUTY_LOG]) { expect(byId(id), id).toBeTruthy(); expect(REQUIRED).not.toContain(id); }
  });
  it('ending: keys only → low, the log or one trace → mid, two traces and an answer → full', () => {
    expect(endingTier(REQUIRED)).toBe('low');
    expect(endingTier([...REQUIRED, DUTY_LOG])).toBe('mid');
    expect(endingTier([...REQUIRED, TRACES[0]])).toBe('mid');
    expect(endingTier([...REQUIRED, TRACES[0], TRACES[2]])).toBe('mid');            // 대답하지 않고 나갔다
    expect(endingTier([...REQUIRED, TRACES[0], TRACES[2]], true)).toBe('full');
    expect(endingTier(REQUIRED, true)).toBe('low');
    expect(canAnswer([TRACES[1]])).toBe(false); expect(canAnswer([TRACES[1], TRACES[2]])).toBe(true);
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
