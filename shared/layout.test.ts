import { describe, expect, it } from 'vitest';
import building from '../data/building.json';
import { LAYOUT, WORLD } from './constants';
import { FLOOR_INDEX, HIDE_CAPACITY_DEFAULT, buildLayout, findPath, floorExtent, getRoom, hideCapacity, holdSeats, pathsTo, pointLevel, roomCenter, segmentsBlock, stairGeom, stairZone } from './layout';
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

  it('hide spot capacity comes from building data: wc stall 2, others 1 (GDD 4절 Q-8)', () => {
    const def = building as unknown as BuildingDef;
    expect(def.hideCapacity).toMatchObject({ wc: 2, hall: 4 });
    expect(HIDE_CAPACITY_DEFAULT).toBe(1);
    for (const f of layout.floors) for (const h of f.hideSpots) {
      const type = f.rooms.find((r) => r.id === h.roomId)!.type;
      expect(h.capacity, h.id).toBe(def.hideCapacity?.[type] ?? 1);
      expect(hideCapacity(f, h.id)).toBe(h.capacity);
    }
    const f3 = layout.floors.find((f) => f.id === '3F')!;
    expect(f3.hideSpots.some((h) => h.capacity === 2)).toBe(true);   // 화장실 칸
    expect(f3.hideSpots.some((h) => h.capacity === 1)).toBe(true);   // 교탁 밑·청소도구함
    expect(hideCapacity(f3, 'nope')).toBe(0);
    // 데이터만 바꾸면 정원이 바뀐다
    const alt = buildLayout({ ...def, hideCapacity: { classroom: 3 } });
    const typeOf = (id: string) => alt.floors.flatMap((f) => f.rooms).find((r) => r.id === id)!.type;
    const altSpots = alt.floors.flatMap((f) => f.hideSpots);
    expect(altSpots.filter((h) => typeOf(h.roomId) === 'classroom').length).toBeGreaterThan(0);
    for (const h of altSpots) expect(h.capacity).toBe(typeOf(h.roomId) === 'classroom' ? 3 : 1);
  });

  it('hold room is the 2F main office with 8 seats inside, apart, clear of doors (P-24)', () => {
    const def = building as unknown as BuildingDef;
    expect(def.holdRoomId).toBe('2f-main-office');
    const r = getRoom(layout, def.holdRoomId)!;
    expect(r.floor).toBe('2F');
    const seats = holdSeats(layout, def);
    expect(seats).toHaveLength(8);
    const m = 0.4;
    for (const s of seats) {
      expect(s.x).toBeGreaterThan(r.rect.x0 + m); expect(s.x).toBeLessThan(r.rect.x1 - m);
      expect(s.z).toBeGreaterThan(r.rect.z0 + m); expect(s.z).toBeLessThan(r.rect.z1 - m);
      for (const d of r.doors) expect(Math.hypot(s.x - d.pos.x, s.z - d.pos.z)).toBeGreaterThan(1.5);
    }
    for (let i = 0; i < seats.length; i++) for (let j = i + 1; j < seats.length; j++) {
      expect(Math.hypot(seats[i]!.x - seats[j]!.x, seats[i]!.z - seats[j]!.z), `${i}-${j}`).toBeGreaterThan(0.8);
    }
    expect(holdSeats(layout, { ...def, holdRoomId: 'nope' })).toEqual([]);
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
    for (const id of ['2f-chair', '3f-blank1']) {
      const r = getRoom(layout, id)!;
      expect(r.annex).toBeUndefined(); expect(r.deadEnd).toBeUndefined();
      expect(r.rect.x0).toBeCloseTo(0);
      expect(r.rect.z0).toBeCloseTo(1.5);
    }
    // T5-52: 4층 음악실은 서쪽 끝 막다른 방(전실 → 짧은 통로 → 문), 서쪽 교실 2-12 는 그 동쪽 벽에서 시작하고 복도 쪽 문이 하나
    const m = getRoom(layout, '4f-music')!, c = getRoom(layout, '2-12')!;
    expect(m.deadEnd).toBe(true); expect(m.rect.x0).toBeCloseTo(0); expect(m.rect.x1).toBeCloseTo(8);
    expect(m.doors.length).toBe(1); expect(c.rect.x0).toBeCloseTo(m.rect.x1); expect(c.doors.length).toBe(1);
    const w = (id: string) => { const r = getRoom(layout, id)!.rect; return r.x1 - r.x0; };
    expect(w('3f-blank1')).toBeLessThan(w('2-1'));
  });
});

describe('glass partition between 교무실 and 교감실 (T3-42)', () => {
  const f2 = layout.floors.find((f) => f.id === '2F')!;
  const main = getRoom(layout, '2f-main-office')!, vice = getRoom(layout, '2f-vice')!;
  const unit = WORLD.L / 10.4;   // 2F 방 폭 합(w) 10.4
  it('교감실 is a small room (3.5 m, T5-81) with one corridor door, 교무실 took the width; others keep their x', () => {
    expect(vice.rect.x1 - vice.rect.x0).toBeCloseTo(0.28 * unit, 3);
    expect(vice.doors.filter((d) => Math.abs(d.pos.z - WORLD.CORRIDOR_HALF) < 1e-6)).toHaveLength(1);
    expect(main.rect.x1).toBeCloseTo(vice.rect.x0, 6);
    expect(getRoom(layout, '2f-lounge-m')!.rect.x0).toBeCloseTo(vice.rect.x1, 6);
  });
  it('one shared glass door; the corridor door stays doors[0] of both rooms; wall has a gap there', () => {
    expect(main.partition).toEqual({ x: main.rect.x1, to: '2f-vice', doorZ: expect.any(Number) });
    const side = (r: typeof main) => r.doors.filter((d) => !d.isExit && Math.abs(d.pos.z - WORLD.CORRIDOR_HALF) > 1e-6);
    expect(side(main)).toHaveLength(1); expect(side(vice)).toHaveLength(1);
    expect(side(main)[0]!.pos).toEqual(side(vice)[0]!.pos);
    expect(Math.abs(main.doors[0]!.pos.z - WORLD.CORRIDOR_HALF)).toBeLessThan(1e-6);
    expect(Math.abs(vice.doors[0]!.pos.z - WORLD.CORRIDOR_HALF)).toBeLessThan(1e-6);
    const z = main.partition!.doorZ, x = main.rect.x1;
    expect(segmentsBlock(f2.walls, { x: x - 1, z }, { x: x + 1, z })).toBe(false);
    expect(segmentsBlock(f2.walls, { x: x - 1, z: z + 2 }, { x: x + 1, z: z + 2 })).toBe(true);
    expect(f2.objects.filter((o) => o.kind === 'door' && (o.roomId === main.id || o.roomId === vice.id))).toHaveLength(4);   // 복도 문 2 + 1 + 칸막이 1
  });
  it('chaser path from 교감실 to 교무실 goes through the glass door, not the corridor', () => {
    const p = findPath(layout, { floor: '2F', pos: roomCenter(vice) }, { floor: '2F', pos: roomCenter(main) })!;
    expect(p.every((q) => q.pos.z >= WORLD.CORRIDOR_HALF - 0.01)).toBe(true);   // 복도(z<1.5)로 나가지 않는다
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

  it('every room center (mezzanines included, elevators excluded) reaches the main entrance, path never crosses walls', () => {
    const wallsOf = new Map(layout.floors.map((f) => [f.id, f.walls]));
    for (const f of layout.floors) for (const r of f.rooms) {
      if (r.type === 'elevator') continue;   // 못 타는 엘리베이터(Q-2): 들어갈 수 없다
      const p = findPath(layout, { floor: f.id, pos: roomCenter(r) }, goal);
      expect(p, `${r.id}`).not.toBeNull();
      for (let i = 1; i < p!.length; i++) {
        const a = p![i - 1]!, b = p![i]!;
        if (a.floor === b.floor) expect(segmentsBlock(wallsOf.get(a.floor)!, a.pos, b.pos), `${r.id} step ${i}`).toBe(false);
      }
    }
  });

  it('crosses floors through stairs and returns start/end points', () => {
    const from = { floor: '6F' as const, pos: roomCenter(getRoom(layout, '6f-study')!) };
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

describe('mezzanine rooms (P-10, T3-0)', () => {
  const stair0 = (fid: string) => {
    const hall = getRoom(layout, '1f-door-w2')!;
    const cx = (hall.rect.x0 + hall.rect.x1) / 2;
    return layout.floors.find((f) => f.id === fid)!.stairs.find((s) => Math.abs((s.x0 + s.x1) / 2 - cx) < 1e-6)!;
  };
  const cases = [['m25-cafeteria', '2F', 'cafeteria'], ['m35-cafeteria', '3F', 'cafeteria'], ['m45-hall', '4F', 'hall']] as const;

  it('belong to the lower floor, sit 1.8 m up, 31 x 20 m north of the west stair, two doors from the landing', () => {
    for (const [id, fid, type] of cases) {
      const r = getRoom(layout, id)!;
      const st = stair0(fid);
      expect(r.floor).toBe(fid); expect(r.type).toBe(type); expect(r.dy).toBe(LAYOUT.MEZZ_DY);
      expect(r.rect.x1 - r.rect.x0).toBeCloseTo(31); expect(r.rect.z1 - r.rect.z0).toBeCloseTo(20);
      expect(r.rect.z1).toBeCloseTo(st.z0);
      expect(r.rect.x0).toBeLessThanOrEqual(st.x0); expect(r.rect.x1).toBeGreaterThanOrEqual(st.x1);
      expect(r.doors).toHaveLength(2);
      const fl = layout.floors.find((f) => f.id === fid)!;
      for (const d of r.doors) {
        expect(d.isExit).toBe(false); expect(d.pos.z).toBeCloseTo(st.z0);
        expect(d.pos.x - WORLD.DOOR_W / 2).toBeGreaterThan(st.x0); expect(d.pos.x + WORLD.DOOR_W / 2).toBeLessThan(st.x1);
        expect(segmentsBlock(fl.walls, { x: d.pos.x, z: d.pos.z + 0.5 }, { x: d.pos.x, z: d.pos.z - 0.5 }), id).toBe(false);
      }
      expect(segmentsBlock(fl.walls, { x: st.x0 + 0.05, z: st.z0 + 0.5 }, { x: st.x0 + 0.05, z: st.z0 - 0.5 })).toBe(true);   // 문 밖 뒷벽은 막힘
      const corridor = { x: (st.x0 + st.x1) / 2 + 20, z: 0 };
      expect(segmentsBlock(fl.walls, corridor, roomCenter(r))).toBe(true);   // 본관 복도와 직접 이어지지 않는다
    }
    const upper = layout.floors.find((f) => f.id === '5F')!;
    expect(upper.rooms.some((r) => r.dy !== undefined)).toBe(false);
  });

  it('the stair back wall of the floor above stays closed (enter only as the lower floor)', () => {
    const st = stair0('5F');
    const d = getRoom(layout, 'm45-hall')!.doors[0]!;
    expect(segmentsBlock(layout.floors.find((f) => f.id === '5F')!.walls.filter((w) => w.a.z === st.z0 && w.b.z === st.z0 && w.a.x >= st.x0 - 1e-6 && w.b.x <= st.x1 + 1e-6),
      { x: d.pos.x, z: d.pos.z + 0.5 }, { x: d.pos.x, z: d.pos.z - 0.5 })).toBe(true);
  });

  it('is reached from both the floor below and the floor above through the landing node; all its nodes are lower-floor nodes', () => {
    const r = getRoom(layout, 'm35-cafeteria')!;
    const c = { floor: '3F' as const, pos: roomCenter(r) };
    for (const from of [{ floor: '3F' as const, pos: { x: 60, z: 0 } }, { floor: '4F' as const, pos: { x: 60, z: 0 } }]) {
      const p = findPath(layout, from, c)!;
      expect(p, from.floor).not.toBeNull();
      const inside = p.filter((q) => q.pos.z < r.rect.z1);
      expect(inside.every((q) => q.floor === '3F')).toBe(true);
      expect(p.length).toBeLessThan(40);
    }
    // 계단참 노드 L: 3F 소속, 계단실 뒤쪽, 위층(4F) N 과 이어지고 반층 방 문 밖 노드와 이어진다
    const land = layout.nav.filter((n) => n.floor === '3F' && n.pos.z < -6 && n.links.some((l) => layout.nav[l]!.floor === '4F'));
    expect(land).toHaveLength(1);
    expect(land[0]!.links.filter((l) => Math.abs(layout.nav[l]!.pos.z - (r.rect.z1 + LAYOUT.NAV_OUT)) < 1e-6)).toHaveLength(2);
  });
});

describe('stairwell centre wall and stair nodes (T3-1c)', () => {
  const inStair = (fid: string, p: { x: number; z: number }) =>
    layout.floors.find((f) => f.id === fid)!.stairs.some((s) => p.x >= s.x0 && p.x <= s.x1 && p.z >= s.z0 && p.z <= s.z1);

  it('centre wall splits up and down flights on every stair; entry and landing stay open across the width', () => {
    for (const f of layout.floors) for (const s of f.stairs) {
      const g = stairGeom(s), zMid = (g.zEntry + g.zLand) / 2;
      expect(segmentsBlock(f.walls, { x: g.xUp, z: zMid }, { x: g.xDown, z: zMid }), `${f.id} ${g.cx}`).toBe(true);
      expect(segmentsBlock(f.walls, { x: g.xUp, z: g.zEntryNode }, { x: g.xDown, z: g.zEntryNode })).toBe(false);
      expect(segmentsBlock(f.walls, { x: g.xUp, z: g.zLandNode }, { x: g.xDown, z: g.zLandNode })).toBe(false);
      expect(segmentsBlock(f.walls, { x: g.cx, z: g.zEntryNode }, { x: g.cx, z: g.zLandNode })).toBe(true);   // 가운데로 곧장은 못 간다
    }
  });

  it('every floor-changing nav link joins a flight node and a landing node inside the same stairwell, one floor apart', () => {
    let n = 0;
    for (const a of layout.nav) for (const id of a.links) {
      const b = layout.nav[id]!;
      if (a.floor === b.floor || a.id > b.id) continue;
      n++;
      expect(Math.abs(FLOOR_INDEX[a.floor] - FLOOR_INDEX[b.floor])).toBe(1);
      expect(inStair(a.floor, a.pos) && inStair(b.floor, b.pos), `${a.id}-${b.id}`).toBe(true);   // 서버 층 전환 검증(두 위치 모두 계단실 안)
      const st = layout.floors.find((f) => f.id === a.floor)!.stairs.find((s) => a.pos.x >= s.x0 && a.pos.x <= s.x1)!;
      const g = stairGeom(st);
      expect([a, b].filter((q) => Math.abs(q.pos.z - g.zLandNode) < 1e-6 && Math.abs(q.pos.x - g.cx) < 1e-6)).toHaveLength(1);
    }
    expect(n).toBeGreaterThan(10);
  });
});

describe('elevator (Q-2, T3-0)', () => {
  it('same x on every non-partial floor, north row right west of the central stair, door on the corridor but the wall stays closed, no nav nodes (T3-35)', () => {
    const xs: number[] = [];
    for (const f of layout.floors) {
      const e = f.rooms.filter((r) => r.type === 'elevator');
      if (f.id === '6F') { expect(e).toHaveLength(0); continue; }
      expect(e, f.id).toHaveLength(1);
      const r = e[0]!;
      expect(r.id).toBe(`${f.id.toLowerCase()}-elev`);
      xs.push((r.rect.x0 + r.rect.x1) / 2);
      const d = r.doors[0]!;
      expect(d.pos.z).toBeCloseTo(-WORLD.CORRIDOR_HALF);
      const gap = (building as { elevator: { gapM?: number } }).elevator.gapM ?? 0;   // T5-22: 계단에서 방 두 칸(gapM) 서쪽
      const st = f.stairs.find((q) => q.z1 < 0 && Math.abs(q.x0 - gap - r.rect.x1) < 1e-6);
      expect(st, `${f.id} central stair is gapM east of the elevator`).toBeTruthy();
      expect(segmentsBlock(f.walls, { x: d.pos.x, z: 0 }, roomCenter(r))).toBe(true);
      expect(layout.nav.some((n) => n.floor === f.id && n.pos.x > r.rect.x0 && n.pos.x < r.rect.x1 && n.pos.z < -WORLD.CORRIDOR_HALF)).toBe(false);
    }
    for (const x of xs) expect(x).toBeCloseTo(xs[0]!);
    // T5-22: 2층 북쪽 줄 서→동 = 엘리베이터 | 평가관리실 | 교무자료실 | 중앙계단 | 남교사 화장실
    const f2 = layout.floors.find((f) => f.id === '2F')!;
    const row = ['2f-elev', '2f-exam', '2f-teach-data', '2f-wc-m'].map((id) => getRoom(layout, id)!.rect);
    for (let i = 0; i + 1 < row.length; i++) expect(row[i]!.x1, `2F north order ${i}`).toBeLessThanOrEqual(row[i + 1]!.x0 + 1e-6);
    const st2 = f2.stairs.find((q) => q.z1 < 0 && q.x0 > row[2]!.x1 - 1e-6 && q.x0 < row[3]!.x0 + 1e-6)!;
    expect(st2).toBeTruthy();
    expect(row[2]!.x1).toBeCloseTo(st2.x0);
    expect(row[3]!.x0).toBeCloseTo(st2.x1);
    const e4 = getRoom(layout, '4f-elev')!;   // T3-67: 중앙계단이 3학년부 교무실 정면으로 옮겨져 엘리베이터는 3학년부 서쪽 이웃 2-7 맞은편(복도 건너), 2-7 중심에서 6m 안
    expect(Math.abs((e4.rect.x0 + e4.rect.x1) / 2 - (getRoom(layout, '2-7')!.rect.x0 + getRoom(layout, '2-7')!.rect.x1) / 2)).toBeLessThan(9);   // T5-22: 엘리베이터가 방 두 칸 서쪽으로 옮겨 6m→9m
  });
});

describe('main entrance (T5-30)', () => {
  it('is an open hall straight across from the central stair: no corridor wall, no door object, exit door on the outer wall', () => {
    const hall = getRoom(layout, '1f-door-main')!, f1 = layout.floors.find((f) => f.id === '1F')!;
    const cx = (hall.rect.x0 + hall.rect.x1) / 2;
    expect(f1.stairs.some((q) => q.z1 < 0 && Math.abs((q.x0 + q.x1) / 2 - cx) < 1e-6)).toBe(true);
    expect(hall.rect.x1 - hall.rect.x0).toBeLessThan(5);
    for (const dx of [-1.9, -1, 0, 1, 1.9]) expect(segmentsBlock(f1.walls, { x: cx + dx, z: 0 }, { x: cx + dx, z: 3 }), `dx ${dx}`).toBe(false);
    expect(f1.objects.some((o) => o.id.startsWith('1f-door-main-door'))).toBe(false);
    expect(hall.doors.some((d) => d.isExit && d.pos.z === 9)).toBe(true);
  });
});

describe('single-loaded corridor (P-10)', () => {
  it('corridor north wall is an exterior wall: open only at north-room doors and stair openings, mostly not backed by rooms', () => {
    for (const f of layout.floors) {
      if (f.id === '6F') continue;
      const ext = floorExtent(f);
      const north = f.rooms.filter((r) => r.type !== 'elevator' && Math.abs(r.rect.z1 + WORLD.CORRIDOR_HALF) < 1e-6 && r.rect.z0 < -WORLD.CORRIDOR_HALF);
      const backed = north.reduce((q, r) => q + r.rect.x1 - r.rect.x0, 0) + f.stairs.filter((s) => s.z1 < 0).reduce((q, s) => q + s.x1 - s.x0, 0);
      expect(backed / ext, f.id).toBeLessThan(0.5);
      const openings = [...north.map((r) => ({ c: r.doors[0]!.pos.x, h: WORLD.DOOR_W / 2 })),
        ...f.stairs.filter((s) => s.z1 < 0).map((s) => ({ c: (s.x0 + s.x1) / 2, h: LAYOUT.STAIR_OPEN_W / 2 }))];
      for (let x = Math.max(1, ...f.rooms.filter((r) => r.annex || r.deadEnd).map((r) => r.rect.x1)) + 0.25; x < ext - 0.5; x += 0.5) {
        if (openings.some((o) => Math.abs(Math.abs(o.c - x) - o.h) < 0.05)) continue;   // 개구부 가장자리는 건너뜀
        const open = !segmentsBlock(f.walls, { x, z: -1.0 }, { x, z: -2.0 });
        expect(open, `${f.id} x=${x}`).toBe(openings.some((o) => Math.abs(o.c - x) < o.h));
      }
    }
  });
});

describe('T3-10 계단·반층', () => {
  const DY = LAYOUT.MEZZ_DY;
  it('④ 반층 강당 무대 좌우 막 틈 은신처 둘(정원 4씩)이 생긴다', () => {
    const f4 = layout.floors.find((f) => f.id === '4F')!;
    const hall = f4.rooms.find((r) => r.type === 'hall' && r.dy)!;
    expect(hall).toBeDefined();
    const spots = f4.hideSpots.filter((h) => { const p = h.pos; const r = hall.rect; return p.x > r.x0 && p.x < r.x1 && p.z > r.z0 && p.z < r.z1; });
    expect(spots.length).toBe(2);
    expect(spots.every((h) => h.capacity === 4)).toBe(true);
    const mid = (hall.rect.x0 + hall.rect.x1) / 2;
    expect(spots[0]!.pos.x - hall.rect.x0).toBeCloseTo(hall.rect.x1 - spots[1]!.pos.x); expect(spots[0]!.pos.x).toBeLessThan(mid);
  });
  it('⑥ 계단 길(노드 사이 선)은 중앙 벽 끝에서 0.3m(추격자 반지름) 넘게 떨어진다', () => {
    const segDist = (p: { x: number; z: number }, a: { x: number; z: number }, b: { x: number; z: number }) => {
      const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz;
      const t = l2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / l2)) : 0;
      return Math.hypot(a.x + dx * t - p.x, a.z + dz * t - p.z);
    };
    for (const f of layout.floors) for (const st of f.stairs) {
      const g = stairGeom(st);
      for (const end of [{ x: g.cx, z: g.zEntry }, { x: g.cx, z: g.zLand }]) {
        for (const n of layout.nav) {
          if (n.floor !== f.id) continue;
          for (const id of n.links) {
            const m = layout.nav[id]!;
            if (segmentsBlock([{ a: { x: g.cx, z: g.zEntry }, b: { x: g.cx, z: g.zLand } }], n.pos, m.pos)) continue;
            const inside = (q: { x: number; z: number }) => q.x > st.x0 && q.x < st.x1 && q.z > Math.min(st.z0, st.z1) && q.z < Math.max(st.z0, st.z1);
            if (!inside(n.pos) && !inside(m.pos)) continue;
            expect(segDist(end, n.pos, m.pos), `${f.id} ${n.id}-${id}`).toBeGreaterThan(0.3);
          }
        }
      }
    }
  });
  it('① stairZone·pointLevel: 입구 0, 올라가는 계단 +, 내려가는 계단 −, 반층 방 +MEZZ_DY', () => {
    const f3 = layout.floors.find((f) => f.id === '3F')!, st = f3.stairs[0]!, g = stairGeom(st);
    expect(stairZone(st, { x: g.cx, z: g.zEntryNode })).toBe('entry');
    expect(stairZone(st, { x: g.xUp, z: g.zFlightNode })).toBe('up');
    expect(stairZone(st, { x: g.xDown, z: g.zFlightNode })).toBe('down');
    expect(stairZone(st, { x: g.cx, z: g.zLandNode })).toBe('landing');
    expect(pointLevel(layout, '3F', { x: g.cx, z: g.zEntryNode })).toBe(0);
    expect(pointLevel(layout, '3F', { x: g.xUp, z: g.zFlightNode })).toBeGreaterThan(0);
    expect(pointLevel(layout, '3F', { x: g.xDown, z: g.zFlightNode })).toBeLessThan(0);
    const mezz = f3.rooms.find((r) => r.dy)!;
    expect(pointLevel(layout, '3F', roomCenter(mezz))).toBeCloseTo(DY);
  });
  it('③ 같은 2D 자리의 위·아래 층참: dy 로 맞는 쪽 노드에서 길을 찾는다', () => {
    const f3 = layout.floors.find((f) => f.id === '3F')!, g = stairGeom(f3.stairs[0]!);
    const p = findPath(layout, { floor: '3F', pos: { x: g.cx, z: g.zLandNode }, dy: DY }, { floor: '4F', pos: { x: 40, z: 0 } })!;
    expect(p[1]!.dy).toBeCloseTo(DY);   // 3층 소속 위 층참(3~4층)
    const q = findPath(layout, { floor: '3F', pos: { x: g.cx, z: g.zLandNode }, dy: -DY }, { floor: '2F', pos: { x: 40, z: 0 } })!;
    expect(q.every((pt) => pt.floor !== '4F')).toBe(true);
  });
});

describe('T5-21b wide office entrance', () => {
  it('stands straight across from the central stair; the info room beside it is lounge-sized with one door (T5-142)', () => {
    const f = layout.floors.find((q) => q.id === '2F')!, st = f.stairs[1]!, info = getRoom(layout, '2f-info')!, main = getRoom(layout, '2f-main-office')!, lounge = getRoom(layout, '2f-lounge-m')!;
    expect(main.doors[1]!.pos.x).toBeCloseTo((st.x0 + st.x1) / 2, 2);
    expect(info.rect.x1).toBeCloseTo(main.rect.x0, 6);
    expect(info.rect.x1 - info.rect.x0).toBeCloseTo(lounge.rect.x1 - lounge.rect.x0, 3);
    expect(info.doors).toHaveLength(1);
  });
  it('2f-main-office-door2 is 1.6m: open 0.2m from each edge, closed 1.0m beyond the centre-line gap; other doors stay 1.0m', () => {
    const f = layout.floors.find((q) => q.id === '2F')!;
    const room = getRoom(layout, '2f-main-office')!;
    const d = room.doors[1]!, d1 = room.doors[0]!;
    expect(d.width).toBe(1.6);
    expect(d1.width).toBeUndefined();
    const z0 = d.pos.z - 0.5, z1 = d.pos.z + 0.5;   // 복도 쪽 / 방 안쪽
    for (const dx of [-0.6, 0.6, -0.8 + 0.2, 0.8 - 0.2]) expect(segmentsBlock(f.walls, { x: d.pos.x + dx, z: -0.5 + (d.pos.z > 0 ? 0 : 0) + 0 }, { x: d.pos.x + dx, z: d.pos.z + 0.5 }), `edge ${dx}`).toBe(false);
    for (const dx of [-0.85, 0.85]) expect(segmentsBlock(f.walls, { x: d.pos.x + dx, z: d.pos.z - 0.5 }, { x: d.pos.x + dx, z: d.pos.z + 0.5 }), `outside ${dx}`).toBe(true);
    expect(z1 - z0).toBeCloseTo(1);
    const obj = f.objects.find((o) => o.id === '2f-main-office-door2')!;
    expect(obj.span).toBe(1.6);
    expect(f.objects.find((o) => o.id === '2f-main-office-door1')!.span).toBeUndefined();
  });
});

describe('12/21 west stair mirrored (upEast)', () => {
  it('west stair goes up on the east side on every floor; the other stairs keep the west side', () => {
    for (const f of layout.floors) {
      const sorted = [...f.stairs].sort((a, b) => a.x0 - b.x0);
      sorted.forEach((s, i) => {
        const g = stairGeom(s);
        if (i === 0) {
          expect(s.upEast).toBe(true);
          expect(g.xUp).toBeGreaterThan(g.cx);
          expect(g.xDown).toBeLessThan(g.cx);
          expect(stairZone(s, { x: g.xUp, z: g.zFlightNode })).toBe('up');
          expect(stairZone(s, { x: g.xDown, z: g.zFlightNode })).toBe('down');
          expect(pointLevel(layout, f.id, { x: g.xUp, z: g.zFlightNode })).toBeGreaterThan(0);
        } else {
          expect(s.upEast).toBeUndefined();
          expect(g.xUp).toBeLessThan(g.cx);
        }
      });
    }
  });
  it('6F → 5F path through the mirrored west stair exists', () => {
    const s6 = layout.floors.find((f) => f.id === '6F')!.stairs[0]!, g = stairGeom(s6);
    expect(findPath(layout, { floor: '6F', pos: { x: 12, z: 0 } }, { floor: '5F', pos: { x: g.cx, z: 0 } })).not.toBeNull();
  });
});

describe('pathsTo (T5-110)', () => {
  it('어디서 출발하든 findPath 와 같은 길이로 같은 곳에 닿는다', () => {
    const y = (p: { floor: string; dy?: number }) => layout.floors.find((f) => f.id === p.floor)!.y;
    const len = (p: { floor: string; pos: { x: number; z: number } }[]) => p.reduce((n, q, i) => n + (i ? Math.hypot(q.pos.x - p[i - 1]!.pos.x, q.pos.z - p[i - 1]!.pos.z, y(q) - y(p[i - 1]!)) : 0), 0);
    for (const id of ['4f-council', 'm45-hall', '2-3', '2f-main-office', 'm25-cafeteria', '1f-chem', '1f-door-main', 'b1-physics']) {
      const r = getRoom(layout, id)!, goal = { floor: r.floor, pos: roomCenter(r), dy: r.dy ?? 0 }, find = pathsTo(layout, goal);
      for (const f of layout.floors) for (const q of f.rooms) {
        if (q.type === 'elevator' || q.type === 'locked') continue;
        const from = { floor: f.id, pos: roomCenter(q), dy: q.dy ?? 0 }, a = findPath(layout, from, goal), b = find(from);
        expect(!!b, `${q.id} → ${id}`).toBe(!!a);
        if (a && b) { expect(b[0]).toEqual(from); expect(b.at(-1)).toEqual(goal); expect(len(b), `${q.id} → ${id}`).toBeLessThanOrEqual(len(a) + .6); }
      }
    }
  });
});
