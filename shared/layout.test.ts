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

  it('south rooms tile the full length without gaps or overlaps', () => {
    for (const f of layout.floors) {
      const south = f.rooms.filter((r) => r.rect.z1 > 8.9).sort((a, b) => a.rect.x0 - b.rect.x0);
      expect(south[0]!.rect.x0).toBeCloseTo(0);
      for (let i = 1; i < south.length; i++) expect(south[i]!.rect.x0).toBeCloseTo(south[i - 1]!.rect.x1);
      const end = south[south.length - 1]!.rect.x1;
      if (f.id === '6F') expect(end).toBeLessThan(WORLD.L); else expect(end).toBeCloseTo(WORLD.L);
      if (f.id === '6F') expect(floorExtent(f)).toBeGreaterThanOrEqual(end); else expect(floorExtent(f)).toBeCloseTo(end);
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

  it('stairwells are aligned across floors; 6F keeps the two westmost', () => {
    const xs = (id: string) => layout.floors.find((f) => f.id === id)!.stairs.map((s) => s.x0);
    expect(xs('3F')).toHaveLength(4);
    for (const id of ['B1', '1F', '2F', '4F', '5F']) expect(xs(id)).toEqual(xs('3F'));
    expect(xs('6F')).toEqual(xs('3F').slice(0, 2));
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

describe('west annex (gray building)', () => {
  const A = building.annex.widthM;
  it('every floor has annex rooms filling [0, A]; the eastmost spans the corridor band', () => {
    for (const f of layout.floors) {
      const ann = f.rooms.filter((r) => r.annex).sort((a, b) => a.rect.x0 - b.rect.x0);
      expect(ann.length, f.id).toBeGreaterThan(0);
      expect(ann[0]!.rect.x0).toBeCloseTo(0);
      expect(ann[ann.length - 1]!.rect.x1).toBeCloseTo(A);
      const band = ann[ann.length - 1]!;
      expect(band.rect.z0).toBeCloseTo(-1.5);
      expect(band.doors.some((d) => d.pos.x === A && d.pos.z === 0)).toBe(true);
      // 복도(본관)는 별동 구간에 없다: 별동 안 어디에도 non-annex 방이 없음
      for (const r of f.rooms) if (!r.annex) expect(r.rect.x0).toBeGreaterThanOrEqual(A - 1e-6);
    }
  });
  it('annex rooms are chained by doors (1F: meeting - west entrance - admin)', () => {
    const f1 = layout.floors.find((f) => f.id === '1F')!;
    const ids = f1.rooms.filter((r) => r.annex).map((r) => r.id);
    expect(ids).toEqual(['1f-meeting', '1f-door-w', '1f-admin']);
    const meeting = getRoom(layout, '1f-meeting')!, entrance = getRoom(layout, '1f-door-w')!;
    const shared = meeting.doors.find((d) => entrance.doors.some((e) => e.pos.x === d.pos.x && e.pos.z === d.pos.z));
    expect(shared).toBeDefined();
    expect(entrance.doors.some((d) => d.isExit)).toBe(true);
    expect(segmentsBlock(f1.walls, roomCenter(meeting), roomCenter(entrance))).toBe(false);
  });
  it('westmost stair is inside the annex; stair 2 is aligned with 1f-door-w2', () => {
    const f1 = layout.floors.find((f) => f.id === '1F')!;
    const sx = f1.stairs.map((s) => (s.x0 + s.x1) / 2);
    expect(sx[0]!).toBeLessThan(A);
    const w2 = getRoom(layout, '1f-door-w2')!;
    expect(sx[1]!).toBeCloseTo((w2.rect.x0 + w2.rect.x1) / 2);
    const door = w2.doors[0]!;
    expect(door.pos.x).toBeCloseTo(sx[1]!);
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
