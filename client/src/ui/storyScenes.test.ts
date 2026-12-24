import { describe, expect, it } from 'vitest';
import puzzles from '../../../data/puzzles.json';
import story from '../../../data/story.json';
import { NOTES, PAPERS, TALES, known, momentOf, sceneCount, sceneOf, scenes, type Doc } from './storyScenes';

const all = puzzles.puzzles.map((p) => p.id), noteOf = (id: string) => puzzles.puzzles.find((p) => p.id === id)?.reward?.noteId;
const MAIN = puzzles.puzzles.filter((p) => ['first', 'A', 'B', 'C'].includes(p.memoLine ?? '')).map((p) => p.id);
const len = (t?: string) => (t ?? '').replace(/\{\w+\}|\s/g, '').length;

describe('the notebook glues every paper to one scene of that night (T5-106)', () => {
  it('nothing written before is lost: every paper, checklist and ghost story is on some scene', () => {
    const docs = scenes({ solved: all, answered: true, noteOf }).flatMap((s) => s.docs);
    const key = (d: Doc) => (d.kind === 'paper' ? `${d.puzzle}#${d.at}` : d.kind === 'note' ? d.id : '');
    expect(docs.filter((d) => d.kind === 'paper').map(key).sort()).toEqual(Object.entries(PAPERS).flatMap(([id, a]) => a.flatMap((p, i) => (p.figure === 'roster' ? [] : [`${id}#${i}`]))).sort());      // the roster is the first scene's picture
    expect(docs.filter((d) => d.kind === 'note').map(key).sort()).toEqual(Object.keys(NOTES).filter((k) => k !== 'lostbox').sort());
    expect(new Set(docs.flatMap((d) => (d.kind === 'tale' ? d.at : []))).size).toBe(TALES.length);
  });
  it('at the start only the hours are written; the first solved puzzle opens the first page', () => {
    const none = scenes({ solved: [], answered: false, noteOf });
    expect(none).toHaveLength(9); expect(none.some(known)).toBe(false); expect(none.every((s) => s.art === null)).toBe(true);
    const one = scenes({ solved: ['p-5f-locker'], answered: false, noteOf });
    expect(one.filter(known).map((s) => s.id)).toEqual(['d0']); expect(one[0]!.art).toBe('roster');
    expect(sceneCount({ solved: ['p-5f-locker'], answered: false, noteOf })).toEqual({ n: 0, max: 8 });
  });
  it('the three key lines open six scenes; the crescent stays unknown until a trace is found, its picture until the answer', () => {
    expect(sceneCount({ solved: MAIN, answered: false, noteOf })).toEqual({ n: 6, max: 8 });
    const last = (solved: string[], answered: boolean) => scenes({ solved, answered, noteOf }).at(-1)!;
    expect(known(last(MAIN, false))).toBe(false);
    const trace = last([...MAIN, 'p-1f-library'], false);
    expect(known(trace)).toBe(true); expect(trace.art).toBeNull(); expect(trace.docs.some((d) => d.kind === 'paper' && d.puzzle === 'p-1f-library')).toBe(true);
    expect(last([...MAIN, 'p-1f-library'], true)).toMatchObject({ art: 'd8', text: story.diary.at(-1)!.done });
  });
});

describe('what the whole team sees the moment a puzzle is solved (T5-106)', () => {
  it('one moment for every puzzle, short enough to read while walking', () => {
    for (const id of all) {
      const m = momentOf(id);
      expect(m, id).not.toBeNull();
      if (m!.art) { expect(len(m!.title), id).toBeGreaterThan(0); expect(len(m!.text), id).toBeLessThanOrEqual(40); }
      expect(len(m!.say), id).toBeGreaterThan(0); expect(len(m!.say), id).toBeLessThanOrEqual(26);
      expect(m!.art === undefined, id).toBe(sceneOf(id) === null);
    }
  });
  it('the seven puzzles of the key lines: seven pictures, under 400 letters (it was 19 papers and 2,122 letters)', () => {
    expect(MAIN).toHaveLength(7);
    const n = MAIN.reduce((s, id) => { const m = momentOf(id)!; return s + len(m.title) + len(m.text) + len(m.say); }, 0);
    expect(n).toBeLessThan(400);
  });
  it('a moment shows the scene its papers are glued to', () => {
    expect(momentOf('p-3f-switch')).toMatchObject({ art: 'd3', scene: 'd3', title: '밤 10시, 현관' });
    expect(momentOf('p-2f-pc')!.scene).toBe('d8'); expect(momentOf('p-5f-locker')!.scene).toBe('d0'); expect(momentOf('p-b1-circuit')!.scene).toBeNull();
  });
});
