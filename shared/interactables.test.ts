import { describe, expect, it } from 'vitest';
import building from '../data/building.json';
import { SEAT, WORLD } from './constants';
import { NOISE_RADIUS, OBJ, actionNoise, isTrace, nextState, sightWalls } from './interactables';
import { buildLayout, classroomSeats, getFloor, getRoom, segmentsBlock } from './layout';
import type { BuildingDef, InteractableDef, ObjState } from './types';

const def = building as unknown as BuildingDef;
const layout = buildLayout(def);
const allObjs = layout.floors.flatMap((f) => f.objects);
const inRect = (o: InteractableDef, r: { x0: number; x1: number; z0: number; z1: number }) =>
  o.pos.x >= r.x0 - 1e-6 && o.pos.x <= r.x1 + 1e-6 && o.pos.z >= r.z0 - 1e-6 && o.pos.z <= r.z1 + 1e-6;

describe('object placement', () => {
  it('ids are unique across the building and every object has a valid initial state and unit dir', () => {
    expect(new Set(allObjs.map((o) => o.id)).size).toBe(allObjs.length);
    for (const o of allObjs) {
      expect(Math.hypot(o.dir.x, o.dir.z), o.id).toBeCloseTo(1);
      if (!(o.kind === 'door' && o.state === 'locked')) expect(o.state, o.id).toBe(OBJ[o.kind].initial);
    }
  });

  it('objects lie in (or on the wall of) their room; elevator call buttons and corridor objects in the corridor', () => {
    for (const f of layout.floors) for (const o of f.objects) {
      if (o.roomId === 'corridor' || o.kind === 'elevatorCall') { expect(Math.abs(o.pos.z), o.id).toBeLessThan(WORLD.CORRIDOR_HALF); continue; }
      const r = f.rooms.find((q) => q.id === o.roomId)!;
      expect(r, o.id).toBeDefined();
      expect(inRect(o, r.rect), o.id).toBe(true);
    }
  });

  it('doors come from room doors (no exit doors, none on entrance halls), locked rooms have locked doors', () => {
    for (const f of layout.floors) for (const r of f.rooms) {
      const mine = f.objects.filter((o) => o.kind === 'door' && o.roomId === r.id && !o.id.endsWith('-westlink'));
      for (const o of mine) expect(r.doors.some((d) => !d.isExit && d.pos.x === o.pos.x && d.pos.z === o.pos.z)).toBe(true);
      if (r.type === 'exit') expect(mine).toHaveLength(0);
      if (r.type === 'locked') for (const o of mine) expect(o.state).toBe('locked');
    }
    const c = getRoom(layout, '2-1')!;
    expect(getFloor(layout, '3F').objects.filter((o) => o.kind === 'door' && o.roomId === '2-1')).toHaveLength(c.doors.length);
  });

  it('each lit room has one light switch next to its first door', () => {
    for (const f of layout.floors) for (const r of f.rooms) {
      const sw = f.objects.filter((o) => o.kind === 'lightSwitch' && o.roomId === r.id);
      if (r.type === 'exit' || r.type === 'locked' || r.type === 'elevator') { expect(sw).toHaveLength(0); continue; }
      expect(sw, r.id).toHaveLength(1);
      const d = r.doors.find((q) => !q.isExit)!;
      expect(Math.hypot(sw[0]!.pos.x - d.pos.x, sw[0]!.pos.z - d.pos.z), r.id).toBeLessThan(1.2);
    }
  });

  it('hide spot objects mirror floor.hideSpots', () => {
    for (const f of layout.floors) {
      const hs = f.objects.filter((o) => o.kind === 'hideSpot');
      expect(hs.map((o) => o.id).sort()).toEqual(f.hideSpots.map((h) => h.id).sort());
    }
  });

  it('every 3F classroom: chalk and light switch; chairs, blinds and the smart board are decoration only (T5-54)', () => {
    const f3 = getFloor(layout, '3F');
    const classes = f3.rooms.filter((r) => r.type === 'classroom');
    expect(classes.length).toBeGreaterThanOrEqual(10);
    for (const r of classes) {
      const kinds = f3.objects.filter((o) => o.roomId === r.id).map((o) => o.kind);
      for (const k of ['chalk', 'lightSwitch'] as const) expect(kinds.filter((q) => q === k), `${r.id} ${k}`).toHaveLength(1);
    }
    const gone = new Set(['chair', 'blind', 'smartBoard']);
    for (const f of layout.floors) for (const o of f.objects) expect(gone.has(o.kind as string), o.id).toBe(false);
    for (const k of ['chair', 'blind', 'smartBoard']) expect(Object.keys(OBJ)).not.toContain(k);
    for (const k of ['land', 'chair', 'blind', 'smartBoard']) expect(Object.keys(NOISE_RADIUS)).not.toContain(k);
  });

  it('wc and lab get a faucet, the store gets SNACK_COUNT snacks', () => {
    for (const f of layout.floors) for (const r of f.rooms) {
      const n = f.objects.filter((o) => o.roomId === r.id && o.kind === 'faucet').length;
      expect(n, r.id).toBe(r.type === 'wc' || r.type === 'lab' ? 1 : 0);
    }
    expect(allObjs.filter((o) => o.kind === 'snack').length).toBe(3);
  });

  it('north wc faucet sits at the middle basin of the west-wall vanity (T1-1b)', () => {
    // client prefabs.wcRoom: 세면대 x0+0.09..x0+0.64, 가운데 볼 z = z1 - 3.3 (3층 복도 벽 z1=-1.5 → -4.8)
    let n = 0;
    for (const f of layout.floors) for (const r of f.rooms) {
      if (r.type !== 'wc' || Math.abs(r.rect.z1 + WORLD.CORRIDOR_HALF) > 1e-6) continue;
      const o = f.objects.find((q) => q.roomId === r.id && q.kind === 'faucet')!;
      expect(o.pos.z, r.id).toBeCloseTo(r.rect.z1 - 3.3);
      expect(o.pos.x - r.rect.x0, r.id).toBeGreaterThan(0.09);
      expect(o.pos.x - r.rect.x0, r.id).toBeLessThan(0.64);
      expect(o.dir, r.id).toEqual({ x: 1, z: 0 });
      n++;
    }
    expect(n).toBeGreaterThan(0);
    const wc3 = getFloor(layout, '3F').objects.find((q) => q.kind === 'faucet' && getRoom(layout, q.roomId)?.type === 'wc')!;
    expect(wc3.pos.z).toBeCloseTo(-4.8);
  });

  it('elevator room: call button on the corridor side, no door object', () => {
    const fl = getFloor(layout, '3F');
    const objs = fl.objects.filter((o) => o.roomId === '3f-elev');
    expect(objs.map((o) => o.kind)).toEqual(['elevatorCall']);
    const call = objs[0]!;
    expect(Math.abs(call.pos.z)).toBeLessThan(WORLD.CORRIDOR_HALF);
    expect(nextState('elevatorCall', 'idle', 'press')).toBe('idle');
    expect(OBJ.elevatorCall.cooldownScope).toBe('floor');
  });
});

describe('west link door (T3-0)', () => {
  it('every listed floor has one locked door on the west wall (x=0) that never opens and keeps the wall closed', () => {
    for (const f of layout.floors) {
      const o = f.objects.find((q) => q.id === `${f.id.toLowerCase()}-westlink`)!;
      expect(o, f.id).toBeDefined();
      expect(o.kind).toBe('door'); expect(o.state).toBe('locked'); expect(o.pos.x).toBe(0); expect(o.dir).toEqual({ x: 1, z: 0 });
      expect(nextState('door', 'locked', 'open')).toBeNull();
      expect(segmentsBlock(f.walls, { x: 0.5, z: o.pos.z }, { x: -0.5, z: o.pos.z }), f.id).toBe(true);
      if (o.roomId !== 'corridor') expect(getRoom(layout, o.roomId)!.rect.x0).toBeCloseTo(0);
    }
    expect(getFloor(layout, '3F').objects.find((q) => q.id === '3f-westlink')!.roomId).toBe('corridor');
  });
});

describe('classroom seats (GDD 0: 4 x 6, aisles >= 1.0 m)', () => {
  const r = getRoom(layout, '2-1')!;
  const seats = classroomSeats(r.rect);
  it('24 seats in 4 columns x 6 rows, all inside the room', () => {
    expect(seats).toHaveLength(24);
    expect(new Set(seats.map((s) => s.col)).size).toBe(4);
    expect(new Set(seats.map((s) => s.row)).size).toBe(6);
    for (const s of seats) for (const p of [s.desk, s.chair]) {
      expect(p.x).toBeGreaterThan(r.rect.x0); expect(p.x).toBeLessThan(r.rect.x1);
      expect(p.z).toBeGreaterThan(r.rect.z0); expect(p.z).toBeLessThan(r.rect.z1);
    }
  });
  it('the 3 aisles between columns and both side margins are walkable (>= 1.0 m / > 2 player radii)', () => {
    const zs = [...new Set(seats.map((s) => s.desk.z))].sort((a, b) => a - b);
    for (let i = 1; i < zs.length; i++) expect(zs[i]! - zs[i - 1]! - SEAT.DESK_W).toBeGreaterThanOrEqual(1.0);
    expect(zs[0]! - SEAT.DESK_W / 2 - r.rect.z0).toBeGreaterThan(0.6 + 0.18);
    expect(r.rect.z1 - zs[zs.length - 1]! - SEAT.DESK_W / 2).toBeGreaterThan(0.6 + 0.18);
  });
  it('rows do not overlap: each chair back stays in front of the next desk', () => {
    const xs = [...new Set(seats.map((s) => s.desk.x))].sort((a, b) => a - b);
    for (let i = 1; i < xs.length; i++) {
      const chairBack = xs[i - 1]! + SEAT.CHAIR_OFF + SEAT.CHAIR_BACK, nextFront = xs[i]! - SEAT.DESK_D / 2;
      expect(nextFront - chairBack).toBeGreaterThanOrEqual(SEAT.MIN_ROW_GAP - 1e-9);
    }
  });
  it('a short room gets fewer rows instead of overlapping desks', () => {
    const s = classroomSeats({ x0: 0, x1: 6, z0: 1.5, z1: 9 });
    expect(s.length % 4).toBe(0);
    expect(s.length).toBeLessThan(24);
    expect(classroomSeats({ x0: 0, x1: 9, z0: 1.5, z1: 5 })).toHaveLength(0);
  });
});

describe('closed doors block sight', () => {
  const f3 = getFloor(layout, '3F');
  const door = f3.objects.find((o) => o.kind === 'door' && o.roomId === '2-1')!;
  const outside = { x: door.pos.x, z: door.pos.z - door.dir.z * 1.0 };   // 복도
  const inside = { x: door.pos.x + 0.2, z: door.pos.z + door.dir.z * 3.0 }; // 교실 안
  const states = new Map<string, ObjState>();
  const stateOf = (id: string) => states.get(id);

  it('the open doorway alone does not block (walls only)', () => {
    expect(segmentsBlock(f3.walls, outside, inside)).toBe(false);
  });
  it('closed (initial) door blocks; opened door does not; closing again blocks', () => {
    expect(segmentsBlock(sightWalls(f3, stateOf), outside, inside)).toBe(true);
    states.set(door.id, 'open');
    expect(segmentsBlock(sightWalls(f3, stateOf), outside, inside)).toBe(false);
    states.set(door.id, 'closed');
    expect(segmentsBlock(sightWalls(f3, stateOf), outside, inside)).toBe(true);
  });
  it('a closed door leaks no sight through its jamb corner (T1-6b, H-8 ⑤)', () => {
    // 문짝 끝점과 벽 끝점이 만나는 문설주 꼭짓점을 정확히 지나는 선. 끝점 접촉도 막힘이어야 한다
    const tx = -door.dir.z, tz = door.dir.x;                       // 문짝 방향
    const jamb = { x: door.pos.x - tx * 0.5, z: door.pos.z - tz * 0.5 };
    const from = { x: 2 * jamb.x - door.pos.x - door.dir.x * 1.5, z: 2 * jamb.z - door.pos.z - door.dir.z * 1.5 };
    const to = { x: door.pos.x + door.dir.x * 1.5, z: door.pos.z + door.dir.z * 1.5 };
    const closed = (id: string) => (id === door.id ? 'closed' as ObjState : undefined);
    expect(segmentsBlock(sightWalls(f3, closed), from, to)).toBe(true);
    expect(segmentsBlock(sightWalls(f3, closed), to, from)).toBe(true);
  });
  it('objects other than doors never add sight walls', () => {
    const open = new Map(f3.objects.filter((o) => o.kind === 'door').map((o) => [o.id, 'open' as ObjState]));
    expect(sightWalls(f3, (id) => open.get(id)).length).toBe(f3.walls.length);
  });
});

describe('effect table', () => {
  it('door: crouch is silent, running slams, walking is a normal door noise', () => {
    expect(nextState('door', 'closed', 'open')).toBe('open');
    expect(nextState('door', 'open', 'open')).toBeNull();
    expect(nextState('door', 'locked', 'open')).toBeNull();
    expect(actionNoise('door', { run: false, crouch: true })).toBeNull();
    expect(actionNoise('door', { run: true, crouch: false })).toBe('doorSlam');
    expect(actionNoise('door', { run: false, crouch: false })).toBe('door');
  });
  it('traces: open door / light on / faucet on count, a snack taken does not', () => {
    const d = { id: 'x', kind: 'door', roomId: 'r', pos: { x: 0, z: 0 }, dir: { x: 0, z: 1 }, state: 'closed' } as InteractableDef;
    expect(isTrace(d, 'open')).toBe(true);
    expect(isTrace(d, 'closed')).toBe(false);
    expect(isTrace({ ...d, kind: 'snack', state: 'present' }, 'taken')).toBe(false);
    expect(OBJ.faucet.revertS).toBe(20);
  });
});
