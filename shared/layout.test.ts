import { describe, expect, it } from 'vitest';
import building from '../data/building.json';
import { WORLD } from './constants';
import { buildLayout, findPath, floorExtent, getRoom, roomCenter, segmentsBlock } from './layout';
import type { BuildingDef, Rect } from './types';

const layout = buildLayout(building as unknown as BuildingDef);
const overlap = (a: Rect, b: Rect) => a.x0 < b.x1 - 1e-6 && b.x0 < a.x1 - 1e-6 && a.z0 < b.z1 - 1e-6 && b.z0 < a.z1 - 1e-6;

describe('buildLayout', () => {
  it('has 7 floors with y = index * FLOOR_H', () => {
    expect(layout.floors.map((f) => f.id)).toEqual(['B1', '1F', '2F', '3F', '4F', '5F', '6F']);
    expect(layout.floors.map((f) => f.y)).toEqual([-1, 0, 1, 2, 3, 4, 5].map((i) => i * WORLD.FLOOR_H));
  });

  it('south row tiles the full length without gaps', () => {
    for (const f of layout.floors) {
      if (f.id === '6F') continue;   // 부분 층: 방 하나 + 계단뿐, 사이는 빈 공간
      const row = [
        ...f.rooms.filter((r) => r.rect.z1 > 8.9).map((r) => r.rect),
        ...f.stairs.filter((r) => r.z0 > 0),
      ].sort((a, b) => a.x0 - b.x0);
      expect(row[0]!.x0).toBeCloseTo(0);
      for (let i = 1; i < row.length; i++) expect(row[i]!.x0, `${f.id} #${i}`).toBeCloseTo(row[i - 1]!.x1);
      const end = row[row.length - 1]!.x1;
      expect(end).toBeCloseTo(WORLD.L); expect(floorExtent(f)).toBeCloseTo(end);
    }
  });

  it('no two rooms or stairwells overlap, all inside the floor', () => {
    for (const f of layout.floors) {
      const ext = floorExtent(f);
      const rects = [...f.rooms.map((r) => r.rect), ...f.stairs];
      for (const r of rects) { expect(r.x0).toBeGreaterThanOrEqual(-1e-6); expect(r.x1).toBeLessThanOrEqual(ext + 1e-6); }
      for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) {
        expect(overlap(rects[i]!, rects[j]!), `${f.id} ${i}/${j}`).toBe(false);
      }
    }
  });

  it('three stairwells on every floor except 6F (westmost only); none in the west annex', () => {
    const xs = (id: string) => layout.floors.find((f) => f.id === id)!.stairs.map((s) => (s.x0 + s.x1) / 2);
    for (const id of ['B1', '1F', '2F', '3F', '4F', '5F']) { expect(xs(id)).toHaveLength(3); expect(xs(id)).toEqual(xs('1F')); }
    expect(xs('6F')).toEqual(xs('1F').slice(0, 1));
    expect(xs('1F')[0]!).toBeGreaterThan(building.annex.widthM);
  });

  it('second stair is north of the corridor, straight across from 1f-door-w2, on every floor', () => {
    const hall = getRoom(layout, '1f-door-w2')!;
    const cx = (hall.rect.x0 + hall.rect.x1) / 2;
    for (const f of layout.floors) {
      const s = f.stairs.find((q) => Math.abs((q.x0 + q.x1) / 2 - cx) < 1e-6);
      expect(s, f.id).toBeDefined();
      expect(s!.z1).toBeCloseTo(-1.5);
    }
    expect(hall.doors.some((d) => !d.isExit && Math.abs(d.pos.x - cx) < 1e-6)).toBe(true);   // 문 정면에 계단
    expect(hall.rect.x1 - hall.rect.x0).toBeLessThan(5);
  });

  it('every room has a corridor door; exit rooms also have an exterior exit door', () => {
    for (const f of layout.floors) for (const r of f.rooms) {
      expect(r.doors.filter((d) => !d.isExit).length, r.id).toBeGreaterThanOrEqual(1);
      const exits = r.doors.filter((d) => d.isExit);
      expect(exits.length).toBe(r.type === 'exit' ? 1 : 0);
    }
    expect(getRoom(layout, '1f-door-main')!.doors.some((d) => d.isExit && d.pos.z === 9)).toBe(true);
  });

  it('door gaps are open but walls elsewhere block', () => {
    const f1 = layout.floors.find((f) => f.id === '3F')!;
    const room = getRoom(layout, '2-1')!;
    const d = room.doors[0]!;
    expect(segmentsBlock(f1.walls, { x: d.pos.x, z: 0 }, { x: d.pos.x, z: 4 })).toBe(false);
    const c = roomCenter(room);
    expect(segmentsBlock(f1.walls, { x: c.x, z: 0 }, c)).toBe(true);
  });

  it('segmentsBlock counts endpoint contact and collinear overlap as blocked (T1-6b)', () => {
    const wall = { a: { x: 0, z: 0 }, b: { x: 2, z: 0 } };
    expect(segmentsBlock([wall], { x: 2, z: -1 }, { x: 2, z: 1 })).toBe(true);    // 벽 끝점을 지남
    expect(segmentsBlock([wall], { x: 1, z: 1 }, { x: 1, z: 0 })).toBe(true);     // 벽 위에서 멈춤
    expect(segmentsBlock([wall], { x: 1, z: 0 }, { x: 3, z: 0 })).toBe(true);     // 공선 겹침
    expect(segmentsBlock([wall], { x: 2.1, z: -1 }, { x: 2.1, z: 1 })).toBe(false);
    expect(segmentsBlock([wall], { x: 3, z: 0 }, { x: 4, z: 0 })).toBe(false);    // 공선이지만 떨어짐
  });

  it('hide spots lie inside their rooms', () => {
    for (const f of layout.floors) for (const h of f.hideSpots) {
      const r = f.rooms.find((x) => x.id === h.roomId)!;
      expect(h.pos.x).toBeGreaterThan(r.rect.x0); expect(h.pos.x).toBeLessThan(r.rect.x1);
      expect(h.pos.z).toBeGreaterThan(r.rect.z0); expect(h.pos.z).toBeLessThan(r.rect.z1);
    }
    expect(layout.floors.find((f) => f.id === '3F')!.hideSpots.length).toBeGreaterThan(0);
  });

  it('is deterministic', () => {
    expect(JSON.stringify(buildLayout(building as unknown as BuildingDef))).toBe(JSON.stringify(layout));
  });
});

describe('west end', () => {
  const A = building.annex.widthM;
  it('only 1F has the corridor-less annex, filling [0, A]; its eastmost room spans the corridor band', () => {
    for (const f of layout.floors) {
      const ann = f.rooms.filter((r) => r.annex).sort((a, b) => a.rect.x0 - b.rect.x0);
      if (f.id !== '1F') { expect(ann, f.id).toHaveLength(0); continue; }
      expect(ann[0]!.rect.x0).toBeCloseTo(0);
      expect(ann[ann.length - 1]!.rect.x1).toBeCloseTo(A);
      const band = ann[ann.length - 1]!;
      expect(band.rect.z0).toBeCloseTo(-1.5);
      expect(band.doors.some((d) => d.pos.x === A && d.pos.z === 0)).toBe(true);
      for (const r of f.rooms) if (!r.annex) expect(r.rect.x0).toBeGreaterThanOrEqual(A - 1e-6);
    }
  });
  it('1F annex rooms are chained by doors (meeting - west entrance - admin)', () => {
    const f1 = layout.floors.find((f) => f.id === '1F')!;
    expect(f1.rooms.filter((r) => r.annex).map((r) => r.id)).toEqual(['1f-meeting', '1f-door-w', '1f-admin']);
    const meeting = getRoom(layout, '1f-meeting')!, entrance = getRoom(layout, '1f-door-w')!;
    const shared = meeting.doors.find((d) => entrance.doors.some((e) => e.pos.x === d.pos.x && e.pos.z === d.pos.z));
    expect(shared).toBeDefined();
    expect(entrance.doors.some((d) => d.isExit)).toBe(true);
    expect(segmentsBlock(f1.walls, roomCenter(meeting), roomCenter(entrance))).toBe(false);
  });
  it('B1 store, 5F and 6F study rooms are dead-end rooms at the corridor west end', () => {
    for (const id of ['b1-store', '5f-study', '6f-study']) {
      const r = getRoom(layout, id)!;
      expect(r.deadEnd, id).toBe(true);
      expect(r.rect.x0).toBeCloseTo(0);
      expect(r.rect.z0).toBeCloseTo(-1.5);
      expect(r.doors.some((d) => Math.abs(d.pos.x - r.rect.x1) < 1e-6 && d.pos.z === 0)).toBe(true);
    }
  });
  it('2F-4F west rooms are ordinary south rooms with a corridor in front; 3F nameless room is small', () => {
    for (const id of ['2f-chair', '3f-blank1', '4f-music']) {
      const r = getRoom(layout, id)!;
      expect(r.annex).toBeUndefined(); expect(r.deadEnd).toBeUndefined();
      expect(r.rect.x0).toBeCloseTo(0);
      expect(r.rect.z0).toBeCloseTo(1.5);
    }
    const w = (id: string) => { const r = getRoom(layout, id)!.rect; return r.x1 - r.x0; };
    expect(w('3f-blank1')).toBeLessThan(w('2-1'));
  });
});

describe('nav graph', () => {
  it('links are symmetric and never cross walls on a floor', () => {
    const wallsOf = new Map(layout.floors.map((f) => [f.id, f.walls]));
    for (const n of layout.nav) for (const id of n.links) {
      const m = layout.nav[id]!;
      expect(m.links).toContain(n.id);
      if (m.floor === n.floor) expect(segmentsBlock(wallsOf.get(n.floor)!, n.pos, m.pos), `${n.id}-${id}`).toBe(false);
    }
  });
});

describe('findPath', () => {
  const main = getRoom(layout, '1f-door-main')!;
  const goal = { floor: main.floor, pos: roomCenter(main) };

  it('every room center reaches the main entrance, path never crosses walls', () => {
    const wallsOf = new Map(layout.floors.map((f) => [f.id, f.walls]));
    for (const f of layout.floors) for (const r of f.rooms) {
      const p = findPath(layout, { floor: f.id, pos: roomCenter(r) }, goal);
      expect(p, `${r.id}`).not.toBeNull();
      for (let i = 1; i < p!.length; i++) {
        const a = p![i - 1]!, b = p![i]!;
        if (a.floor === b.floor) expect(segmentsBlock(wallsOf.get(a.floor)!, a.pos, b.pos), `${r.id} step ${i}`).toBe(false);
      }
    }
  });

  it('crosses floors through stairs and returns start/end points', () => {
    const from = { floor: '6F' as const, pos: roomCenter(getRoom(layout, '6f-cafe')!) };
    const p = findPath(layout, from, goal)!;
    expect(p[0]).toEqual(from);
    expect(p[p.length - 1]).toEqual(goal);
    expect(new Set(p.map((q) => q.floor)).size).toBe(6);
  });

  it('same-room straight line is returned directly', () => {
    const r = getRoom(layout, '2-1')!;
    const c = roomCenter(r);
    expect(findPath(layout, { floor: '3F', pos: c }, { floor: '3F', pos: { x: c.x + 1, z: c.z } })).toHaveLength(2);
  });
});
