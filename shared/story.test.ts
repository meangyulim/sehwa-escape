import { describe, expect, it } from 'vitest';
import puzzlesJson from '../data/puzzles.json';
import buildingJson from '../data/building.json';
import storyJson from '../data/story.json';
import notesJson from '../data/notes.json';
import { DUTY_LOG, GUIDE_TRACE, HIDDEN, LEARN, ONE_MORE, SCENES, TRACES, canAnswer, endingTier, learnMore, oneMore } from './story';
import type { PuzzleDef } from './types';

const PUZZLES = (puzzlesJson as unknown as { puzzles: PuzzleDef[] }).puzzles;
const byId = (id: string) => PUZZLES.find((p) => p.id === id)!;
const REQUIRED = PUZZLES.filter((p) => ['first', 'A', 'B', 'C'].includes(p.memoLine!)).map((p) => p.id);

describe('the front screen (T5-143) counts what the notebook shows', () => {
  it('eight scenes from the same puzzles as the diary, and hidden teachers in rooms that exist', () => {
    expect(SCENES.map(([id, from]) => ({ id, from }))).toEqual((storyJson as unknown as { diary: { id: string; from: string }[] }).diary.map((d) => ({ id: d.id, from: d.from })));
    const rooms = JSON.stringify(buildingJson);
    for (const r of Object.values(HIDDEN)) expect(rooms).toContain(`"${r}"`);
  });
});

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
  it('after the library the memo says where the rest of the story is (T5-128): only with three keys, one trace and time to spare', () => {
    const lib = [...REQUIRED, GUIDE_TRACE], ids = (solved: string[], left = 999, offered = false) => learnMore(solved, 3, left, offered).map((r) => (r.done ? `✓${r.id}` : r.id));
    expect(learnMore(REQUIRED, 3, 999)).toEqual([]); expect(learnMore(lib, 2, 999)).toEqual([]);
    expect(ids(lib)).toEqual(['p-2f-pc', 'p-b1-circuit', 'p-6f-cafe']);
    expect(ids([...lib, 'p-b1-circuit'])).toEqual(['p-2f-pc', DUTY_LOG, 'p-6f-cafe']);
    expect(ids([...lib, 'p-b1-circuit', DUTY_LOG, 'p-2f-pc'])).toEqual(['✓p-2f-pc', `✓${DUTY_LOG}`, 'p-6f-cafe']);
    expect(ids([...REQUIRED, 'p-6f-cafe'])).toEqual([GUIDE_TRACE, 'p-2f-pc', 'p-b1-circuit', '✓p-6f-cafe']);      // 카페를 먼저 우연히 찾았다: 도서관도 적힌다
    expect(ids(lib, ONE_MORE.MIN_S - 1)).toEqual([]); expect(ids(lib, ONE_MORE.MIN_S - 1, true)).toHaveLength(3); expect(ids(lib, ONE_MORE.KEEP_S - 1, true)).toEqual([]);
  });
  it('every optional place has its line in the memo, with the floor it is on, and the library points to the first of them', () => {
    const places = storyJson.learn.places as Record<string, { where: string; what: string }>, FLOOR: Record<string, string> = { b1: '지하 ', '1f': '1층 ', '2f': '2층 ', '6f': '6층 ' };
    expect(Object.keys(places).sort()).toEqual(LEARN.flat().sort());
    expect(new Set(LEARN.flat())).toEqual(new Set(PUZZLES.filter((p) => !REQUIRED.includes(p.id)).map((p) => p.id)));
    for (const id of LEARN.flat()) { expect(places[id]!.where.startsWith(FLOOR[byId(id).roomId.split('-')[0]!]!), id).toBe(true); expect(places[id]!.what.length, id).toBeGreaterThan(3); }
    for (const [a, b] of LEARN) if (b) { expect(byId(b).requires).toEqual([a]); for (const id of [a!, b]) expect(byId(id).goal!.split(' — ')[0]).toBe(places[id]!.where); }
    expect(places[GUIDE_TRACE]!.where).toBe(storyJson.oneMore.where);
    expect(storyJson.moments['p-1f-library'].text).toContain('옛 교지'); expect(places['p-2f-pc']!.what).toContain('옛 교지');
    expect(storyJson.papers['p-1f-library'][0]!.memo).toContain(places['p-2f-pc']!.where);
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
