import { describe, expect, it } from 'vitest';
import { STORY } from '@sehwa/shared/constants';
import { LIST } from '@sehwa/shared/story';
import { PUZZLES } from './data';
import { TELL_S, Tells, type TellHost, type VisitNow } from './tell';

function rig() {
  let now = 0; const tells = new Tells(), out: string[] = [], s = { ready: true, visit: 'no' as VisitNow, lists: true };
  const host: TellHost = { ready: () => s.ready, visit: () => s.visit, lists: () => s.lists, show: (team, id, t) => out.push(`${team} ${id} ${(t.at / 1000).toFixed(1)}${t.walk ? ' walk' : ''}`), rush: (team) => out.push(`${team} rush ${(now / 1000).toFixed(1)}`) };
  const run = (sec: number) => { for (let i = 0; i < Math.round(sec * 10); i++) { now += 100; tells.step(now, .1, host); } };
  return { tells, out, s, run, now: () => now };
}
const PIANO = 'p-4f-piano', HALL = 'p-4f-hall', LAST = 'p-1f-indicator';

describe('what is told when (T5-125)', () => {
  it('every solved puzzle with a picture is told for five to eight seconds; the circuit board has only a line to say', () => {
    expect(PUZZLES.filter((p) => !TELL_S.has(p.id)).map((p) => p.id)).toEqual(['p-b1-circuit']);
    for (const [id, sec] of TELL_S) { expect(sec, id).toBeGreaterThanOrEqual(STORY.MIN_S); expect(sec, id).toBeLessThanOrEqual(STORY.MAX_S); }
    expect([...TELL_S.values()].reduce((a, b) => a + b, 0)).toBeLessThan(100);      // 모두 봐도 1분 반쯤
  });
  it('the third key: its picture, the list right behind it, and only then she comes', () => {
    const r = rig(); r.tells.add(1, LAST, 0); r.tells.add(1, LIST, 0); r.tells.rushAfter(1); r.run(30);
    const a = .1 + STORY.LEAD_S, b = a + TELL_S.get(LAST)!, c = b + STORY.LIST_S;
    expect(r.out.map((x) => x.split(' ')[1])).toEqual([LAST, LIST, 'rush']);
    expect(Number(r.out[1]!.split(' ')[2])).toBeCloseTo(b, 0); expect(Number(r.out[2]!.split(' ')[2])).toBeCloseTo(c, 0);
    expect(r.tells.still(1, r.now())).toBe(false);
  });
  it('too late in the night for one more: no list, she comes after the picture', () => {
    const r = rig(); r.s.lists = false; r.tells.add(1, LAST, 0); r.tells.add(1, LIST, 0); r.tells.rushAfter(1); r.run(20); expect(r.out.map((x) => x.split(' ')[1])).toEqual([LAST, 'rush']);
  });
  it('the hall as the third key: she comes, looks, goes; then the picture and the list, and she keeps walking', () => {
    const r = rig(); r.s.visit = 'coming'; r.tells.add(1, HALL, 0, true); r.tells.add(1, LIST, 0); r.run(10); expect(r.out).toEqual([]); expect(r.tells.still(1, r.now())).toBe(false);
    r.s.visit = 'in'; r.run(20); expect(r.out).toEqual([]); r.s.visit = 'no'; r.run(1); expect(r.out).toEqual([]); r.run(20);
    expect(r.out.map((x) => x.replace(/ [\d.]+/, ''))).toEqual([`1 ${HALL} walk`, `1 ${LIST} walk`]);
  });
  it('something else solved while they wait in the hall: it is told at once unless she is in there', () => {
    const r = rig(); r.s.visit = 'coming'; r.tells.add(1, HALL, 0, true); r.run(1); r.tells.add(1, PIANO, r.now()); r.run(1); expect(r.out).toHaveLength(1); expect(r.out[0]).toContain(PIANO);
    const q = rig(); q.s.visit = 'in'; q.tells.add(1, HALL, 0, true); q.run(1); q.tells.add(1, PIANO, q.now()); q.run(5); expect(q.out).toEqual([]); q.s.visit = 'no'; q.run(30); expect(q.out.map((x) => x.split(' ')[1])).toEqual([HALL, PIANO]);
  });
  it('she never comes (busy, or called away): the picture is not lost', () => {
    const r = rig(); r.s.visit = 'coming'; r.tells.add(1, HALL, 0, true); r.run(5); r.s.visit = 'no'; r.run(3); expect(r.out).toHaveLength(1); expect(r.out[0]).not.toContain('walk');
  });
  it('waiting for a teammate being caught ends some time', () => { const r = rig(); r.s.ready = false; r.tells.add(1, PIANO, 0); r.run(5); expect(r.out).toEqual([]); r.run(5); expect(r.out).toHaveLength(1); });
  it('teams do not wait for each other', () => { const r = rig(); r.tells.add(1, PIANO, 0); r.tells.add(2, PIANO, 0); r.run(1); expect(r.out).toHaveLength(2); expect(r.tells.still(1, r.now())).toBe(true); r.tells.drop(1); expect(r.tells.still(1, r.now())).toBe(false); });
});
