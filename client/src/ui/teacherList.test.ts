import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import building from '../../../data/building.json';
import lines from '../../../data/lines.json';
import { buildLayout, getRoom } from '@sehwa/shared/layout';
import type { BuildingDef } from '@sehwa/shared/types';
import { Finds, SPOTS, TEACHERS, teacherText } from './teacherList';

const box = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); } }; };
describe('숨은 선생님 (T5-130)', () => {
  it('같은 판을 새로고침해도 찾은 것이 남고, 다른 판에서는 처음부터', () => {
    const s = box(), a = new Finds(s, 'r1:3'); expect(a.add('pe')).toBe(true); expect(a.add('pe')).toBe(false); expect(a.all).toBe(false);
    expect(new Finds(s, 'r1:3').list).toEqual(['pe']); expect(new Finds(s, 'r2:3').list).toEqual([]);
    a.add('chem'); expect(new Finds(s, 'r1:3').all).toBe(true);
  });
  it('저장할 수 없거나 값이 깨져도 놀 수 있다', () => {
    const none = new Finds(null, 'x'); none.add('chem'); expect(none.has('chem')).toBe(true);
    const s = box(); s.setItem('sehwa.teachers', '{'); expect(new Finds(s, 'x').list).toEqual([]);
    s.setItem('sehwa.teachers', '{"round":"x","ids":["chem","누구"]}'); expect(new Finds(s, 'x').list).toEqual(['chem']);
  });
  it('인형마다 글과 그림 두 장이 있고, 자리는 그 방 안이다', () => {
    const lay = buildLayout(building as BuildingDef); expect(Object.keys(lines.ui.teachers.list).sort()).toEqual([...TEACHERS].sort());
    for (const id of TEACHERS) {
      expect(teacherText(id).name).toMatch(/ 선생님$/); expect(teacherText(id).text.length).toBeGreaterThan(0); for (const q of [teacherText(id).say, teacherText(id).bye]) if (q !== undefined) expect(q.length).toBeLessThan(24);
      for (const f of [id, `${id}-wave`]) expect(existsSync(`client/public/img/teachers/${f}.webp`), f).toBe(true);
      const s = SPOTS[id], r = getRoom(lay, s.room)!; expect(s.x).toBeGreaterThan(0.2); expect(s.x).toBeLessThan(r.rect.x1 - r.rect.x0 - 0.2); expect(s.z).toBeGreaterThan(0.2); expect(s.z).toBeLessThan(r.rect.z1 - r.rect.z0 - 0.2);
    }
  });
});
