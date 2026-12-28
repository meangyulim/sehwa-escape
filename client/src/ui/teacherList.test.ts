import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import building from '../../../data/building.json';
import footprints from '../../../data/footprints.json';
import lines from '../../../data/lines.json';
import { buildLayout, getRoom } from '@sehwa/shared/layout';
import { loadFootprints } from '@sehwa/shared/furniture';
import type { BuildingDef } from '@sehwa/shared/types';
import { Finds, SPOTS, TEACHERS, spotAt, teacherText } from './teacherList';

const box = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); } }; };
describe('숨은 선생님 (T5-130)', () => {
  it('같은 판을 새로고침해도 찾은 것이 남고, 다른 판에서는 처음부터', () => {
    const s = box(), a = new Finds(s, 'r1:3'); expect(a.add('pe')).toBe(true); expect(a.add('pe')).toBe(false); expect(a.all).toBe(false);
    expect(new Finds(s, 'r1:3').list).toEqual(['pe']); expect(new Finds(s, 'r2:3').list).toEqual([]);
    a.add('chem'); a.add('geo'); expect(new Finds(s, 'r1:3').all).toBe(true);
  });
  it('저장할 수 없거나 값이 깨져도 놀 수 있다', () => {
    const none = new Finds(null, 'x'); none.add('chem'); expect(none.has('chem')).toBe(true);
    const s = box(); s.setItem('sehwa.teachers', '{'); expect(new Finds(s, 'x').list).toEqual([]);
    s.setItem('sehwa.teachers', '{"round":"x","ids":["chem","누구"]}'); expect(new Finds(s, 'x').list).toEqual(['chem']);
  });
  it('인형마다 글과 그림 두 장이 있고, 자리는 그 방 안이다', () => {
    const lay = buildLayout(building as BuildingDef), floorOf = (room: string) => lay.floors.find((f) => f.rooms.some((q) => q.id === room))!.id; expect(Object.keys(lines.ui.teachers.list).sort()).toEqual([...TEACHERS].sort());
    for (const id of TEACHERS) {
      expect(teacherText(id).name).toMatch(/ 선생님$/); expect(teacherText(id).text.length).toBeGreaterThan(0); expect(teacherText(id).say?.length ?? 0).toBeLessThan(26);
      for (const f of [id, `${id}-wave`]) expect(existsSync(`client/public/img/teachers/${f}.webp`), f).toBe(true);
      const s = SPOTS[id], r = getRoom(lay, s.room)!, at = spotAt(id, r.rect);
      expect(at.x).toBeGreaterThan(r.rect.x0 + 0.2); expect(at.x).toBeLessThan(r.rect.x1 - 0.2); expect(at.z).toBeGreaterThan(r.rect.z0 + 0.2); expect(at.z).toBeLessThan(r.rect.z1 - 0.2);
      // 배치를 바꿔 가구가 밀려도 허공에 뜨지 않게(T5-145): 받침 아래에 그 높이의 가구가 있다
      const under = loadFootprints(footprints as never)[floorOf(s.room)]!.filter((q) => at.x > q.x0 + 0.05 && at.x < q.x1 - 0.05 && at.z > q.z0 + 0.05 && at.z < q.z1 - 0.05 && Math.abs(q.h - s.h) < 0.06);
      expect(under.length, id).toBeGreaterThan(0);
    }
  });
});
