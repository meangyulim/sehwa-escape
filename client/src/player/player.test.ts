import { describe, expect, it } from 'vitest';
import building from '../../../data/building.json';
import { DIFFICULTY, PLAYER } from '@sehwa/shared/constants';
import { buildLayout, classroomSeats, getFloor } from '@sehwa/shared/layout';
import { sightWalls } from '@sehwa/shared/interactables';
import type { BuildingDef, InteractableDef, Segment, Vec2 } from '@sehwa/shared/types';
import { PlayerController } from './controller';
import { InputState } from './input';
import { FEEL } from './tuning';
import { LocalObjects } from './objects';
import { closestOnSegment, deskSegments } from './physics';

const layout = buildLayout(building as unknown as BuildingDef);
const f3 = getFloor(layout, '3F');
const cam = { position: { set() {} }, rotation: { order: '', set() {} } } as never;
const yawFacing = (d: Vec2): number => Math.atan2(-d.x, -d.z);

function make(spawn: Vec2, yaw: number, hooks = {}) {
  const objs = new LocalObjects(layout.floors);
  const input = new InputState();
  const pc = new PlayerController(layout, cam, input, objs, { floor: '3F', pos: spawn, yaw }, hooks);
  return { objs, input, pc };
}
const run = (pc: PlayerController, objs: LocalObjects, s: number): void => { for (let i = 0; i < s * 60; i++) { objs.update(1 / 60); pc.update(1 / 60); } };
const classDoor = (): { door: InteractableDef; out: Vec2 } => {
  const door = f3.objects.find((o) => o.kind === 'door' && f3.rooms.find((r) => r.id === o.roomId)?.type === 'classroom')!;
  return { door, out: { x: door.pos.x - door.dir.x * 1.2, z: door.pos.z - door.dir.z * 1.2 } };
};
const depth = (p: Vec2, door: InteractableDef): number => (p.x - door.pos.x) * door.dir.x + (p.z - door.pos.z) * door.dir.z;

describe('player movement', () => {
  it('closed door blocks, open door lets the player in', () => {
    const { door, out } = classDoor();
    const a = make(out, yawFacing(door.dir));
    a.input.kbY = 1; run(a.pc, a.objs, 3);
    expect(depth(a.pc.pos, door)).toBeLessThan(0);
    const b = make(out, yawFacing(door.dir));
    b.objs.request(door, 'open', out, { run: false, crouch: true });
    b.input.kbY = 1; run(b.pc, b.objs, 3);
    expect(depth(b.pc.pos, door)).toBeGreaterThan(0.8);
  });

  it('never ends up inside walls, doors or desks over a long random walk', () => {
    const { door, out } = classDoor();
    const { pc, objs, input } = make(out, 0);
    objs.request(door, 'open', out, { run: false, crouch: true });
    let seed = 7; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
    input.runLatched = true;
    for (let i = 0; i < 6000; i++) {
      if (i % 40 === 0) { input.kbX = Math.round(rnd() * 2 - 1); input.kbY = rnd() < 0.8 ? 1 : 0; input.addLook((rnd() - 0.5) * 3, 0); }
      objs.update(1 / 60); pc.update(1 / 60);
      const segs: Segment[] = [...sightWalls(f3, (id) => objs.stateOf(id)), ...deskSegments(f3)];
      for (const s of segs) {
        const c = closestOnSegment(pc.pos, s);
        if (Math.hypot(pc.pos.x - c.x, pc.pos.z - c.z) < PLAYER.RADIUS - 1e-3) throw new Error(`stuck in wall at step ${i}`);
      }
    }
  }, 30_000);   // long walk: 5 s default times out when the full suite runs under load

  it('night start in a seat (chair spot overlaps the desk box) is not stuck: walks out in every direction (T3-21d)', () => {
    const f5 = getFloor(layout, '5F');
    const room = f5.rooms.find((r) => r.id === '3-1')!;
    const desks = deskSegments(f5);
    const inside = (p: Vec2) => desks.some((s) => { const c = closestOnSegment(p, s); return Math.hypot(p.x - c.x, p.z - c.z) < PLAYER.RADIUS - 1e-3; });
    for (const seat of [classroomSeats(room.rect)[0]!, classroomSeats(room.rect)[5]!]) {
      expect(inside(seat.chair)).toBe(true);   // the server's seat spot (CONTRACTS: chair spot) starts inside the desk collider
      for (const [kx, ky] of [[0, 1], [-1, 0], [0, -1], [1, 0]] as const) {
        const objs = new LocalObjects(layout.floors), input = new InputState();
        const pc = new PlayerController(layout, cam, input, objs, { floor: '5F', pos: seat.chair, yaw: Math.PI / 2 });
        input.kbX = kx; input.kbY = ky; run(pc, objs, 1.5);
        expect(inside(pc.pos)).toBe(false);
        // stepped out into the aisle (z); along the aisle (forward to the board / back) the way is open
        expect(Math.hypot(pc.pos.x - seat.chair.x, pc.pos.z - seat.chair.z)).toBeGreaterThan(ky ? 1.5 : 0.5);
      }
    }
  });

  it('stamina drains while running and the player cannot run when empty', () => {
    const { door, out } = classDoor();
    const { pc, objs, input } = make(out, yawFacing({ x: -door.dir.x, z: -door.dir.z }));
    input.kbY = 1; input.runHeld = true;
    run(pc, objs, 1); expect(pc.running).toBe(true); expect(pc.stamina).toBeLessThan(0.9);
    run(pc, objs, PLAYER.STAMINA_S);
    expect(pc.stamina).toBeLessThan(0.3); expect(pc.running).toBe(false);
  });

  it('uses the difficulty stamina values (T3-28): easy runs longer than normal', () => {
    const { door, out } = classDoor();
    const { pc, objs, input } = make(out, yawFacing({ x: -door.dir.x, z: -door.dir.z }));
    pc.staminaS = DIFFICULTY.easy.STAMINA_S; pc.staminaRegenS = DIFFICULTY.easy.STAMINA_REGEN_S;
    input.kbY = 1; input.runHeld = true;
    run(pc, objs, 1);
    expect(pc.running).toBe(true); expect(pc.stamina).toBeCloseTo(1 - 1 / DIFFICULTY.easy.STAMINA_S, 2);
  });
});

describe('level view while walking with the thumb (T5-109)', () => {
  const walk = (set: (i: InputState) => void, sec: number, look = 0) => {
    const { pc, objs, input } = make({ x: 40, z: 0 }, -Math.PI / 2); pc.pitch = -.9; set(input);
    for (let t = 0; t < sec; t += 1 / 30) { if (look) input.addLook(look, 0); objs.update(1 / 30); pc.update(1 / 30); }
    return pc.pitch;
  };
  it('eases back to the horizon when only the joystick is held', () => { expect(Math.abs(walk((i) => { i.joyY = 1; }, 4))).toBeLessThan(.1); });
  it('leaves the view alone while the other thumb is looking, while standing, and with the keyboard', () => {
    expect(walk((i) => { i.joyY = 1; }, 4, .01)).toBeCloseTo(-.9);
    expect(walk(() => { /* standing */ }, 4)).toBeCloseTo(-.9);
    expect(walk((i) => { i.kbY = 1; }, 4)).toBeCloseTo(-.9);
  });
});

describe('crouch, no jump (T5-54)', () => {
  it('crouch toggles; the camera never rises above standing eye height and only run noises are made', () => {
    const { door, out } = classDoor();
    const noises: string[] = []; let maxY = 0;
    const camSpy = { position: { set(_x: number, y: number) { maxY = Math.max(maxY, y); } }, rotation: { order: '', set() {} } } as never;
    const objs = new LocalObjects(layout.floors), input = new InputState();
    const pc = new PlayerController(layout, camSpy, input, objs, { floor: '3F', pos: out, yaw: yawFacing(door.dir) }, { onNoise: (n) => noises.push(n.kind) });
    input.pressCrouch(); run(pc, objs, 1);
    expect(pc.crouching).toBe(true);
    input.pressCrouch(); run(pc, objs, 1);
    expect(pc.crouching).toBe(false);
    input.runLatched = true; input.kbY = 1; run(pc, objs, 1);
    expect(maxY).toBeLessThanOrEqual(f3.y + PLAYER.EYE + 1e-6);
    expect(new Set(noises)).toEqual(new Set(['run']));
    expect('pressJump' in input).toBe(false);
  });
});

describe('objects and hiding', () => {
  it('interact toggles the nearest door; running through the desk rows touches no object (chairs are decoration, T5-54)', () => {
    const { door, out } = classDoor();
    const { pc, objs, input } = make(out, yawFacing(door.dir));
    run(pc, objs, 0.1);
    expect(pc.prompt?.key).toBe('door.open');
    input.pressInteract(); run(pc, objs, 0.1);
    expect(objs.stateOf(door.id)).toBe('open');
    const room = f3.rooms.find((r) => r.id === door.roomId)!;
    const seat = classroomSeats(room.rect)[0]!;
    const c = make({ x: seat.chair.x, z: seat.chair.z + 0.825 }, yawFacing({ x: 0, z: -1 }));   // 통로 가운데에서 의자 쪽으로 달림
    const before = f3.objects.map((o) => c.objs.stateOf(o.id));
    c.input.runLatched = true; c.input.kbY = 1; run(c.pc, c.objs, 1.5);
    expect(f3.objects.map((o) => c.objs.stateOf(o.id))).toEqual(before);
  });

  it('door wins over a wall object beside it unless that object is looked at straight on (T3-66)', () => {
    const { door } = classDoor();
    const side = { x: -door.dir.z, z: door.dir.x };
    const start = { x: door.pos.x - door.dir.x * 0.8, z: door.pos.z - door.dir.z * 0.8 };
    const wall = f3.objects.find((o) => o.kind === 'lightSwitch' && o.id !== door.id)!;
    const at = (pc: PlayerController): void => {
      const list = (pc as unknown as { objs: InteractableDef[] }).objs;
      const i = list.findIndex((o) => o.id === wall.id);
      const near = { x: start.x + door.dir.x * 0.45 + side.x * 0.7, z: start.z + door.dir.z * 0.45 + side.z * 0.7 };
      list[i] = { ...wall, pos: near };
    };
    const a = make(start, yawFacing(door.dir)); at(a.pc); run(a.pc, a.objs, 0.1);
    expect(a.pc.prompt?.def.kind).toBe('door');
    const dirToWall = { x: door.dir.x * 0.45 + side.x * 0.7, z: door.dir.z * 0.45 + side.z * 0.7 };
    const b = make(start, yawFacing(dirToWall)); at(b.pc); run(b.pc, b.objs, 0.1);
    expect(b.pc.prompt?.id).toBe(wall.id);
  });

  it('hides and leaves, restoring the entry position', () => {
    const spot = f3.objects.find((o) => o.kind === 'hideSpot')!;
    const start = { x: spot.pos.x + spot.dir.x * 0.7, z: spot.pos.z + spot.dir.z * 0.7 };
    const seen: (string | null)[] = [];
    const { pc, objs, input } = make(start, yawFacing({ x: -spot.dir.x, z: -spot.dir.z }), { onHide: (s: string | null) => seen.push(s) });
    run(pc, objs, 0.1); expect(pc.prompt?.key).toBe('hideSpot.enter');
    input.pressInteract(); run(pc, objs, 0.1);
    expect(pc.hiddenIn).toBe(spot.id); expect(pc.getPose().crouch).toBe(1);
    input.pressInteract(); run(pc, objs, 0.1);
    expect(pc.hiddenIn).toBeNull(); expect(seen).toEqual([spot.id, null]);
  });
});

describe('furniture boxes from the world (T3-49)', () => {
  // a flat 3F corridor stretch with one cabinet box, one rug and one shelf above head height, fed like World.colliders()
  const { out } = classDoor();
  const fy = f3.y;
  const box = (x0: number, z0: number, x1: number, z1: number, y0: number, y1: number) => ({ min: { x: x0, y: fy + y0, z: z0 }, max: { x: x1, y: fy + y1, z: z1 } });
  const cab = box(out.x + 1.0, out.z - 0.4, out.x + 1.6, out.z + 0.4, 0, 1.8);
  const terrain = (boxes: ReturnType<typeof box>[]) => ({ groundAt: () => fy, stairLink: () => null, colliders: () => boxes, walls: () => f3.walls });
  const east = yawFacing({ x: 1, z: 0 });

  it('a cabinet box blocks the player like a wall (before: walked through)', () => {
    const { pc, objs, input } = make(out, east);
    pc.setTerrain(terrain([cab]));
    input.kbY = 1; run(pc, objs, 2);
    expect(pc.pos.x).toBeLessThan(cab.min.x - PLAYER.RADIUS + FEEL.BODY_SLACK + 0.02);
    expect(pc.pos.x).toBeGreaterThan(cab.min.x - PLAYER.RADIUS - 0.05);      // 가구에는 몸을 BODY_SLACK 만큼 작게 본다(T5-94)
  });

  it('rugs (low) and things above head height do not block', () => {
    const { pc, objs, input } = make(out, east);
    pc.setTerrain(terrain([box(out.x + 1.0, out.z - 0.4, out.x + 1.6, out.z + 0.4, 0, 0.05), box(out.x + 1.0, out.z - 0.4, out.x + 1.6, out.z + 0.4, 1.9, 2.4)]));
    input.kbY = 1; run(pc, objs, 1.5);
    expect(pc.pos.x).toBeGreaterThan(out.x + 2.0);
  });

  it('a spot the server put inside a box (hold seat, start chair) is not pushed out; the box blocks again once left', () => {
    const inBox = { x: (cab.min.x + cab.max.x) / 2, z: out.z };
    const { pc, objs, input } = make(inBox, east);
    pc.setTerrain(terrain([cab]));
    run(pc, objs, 0.2);
    expect(pc.pos).toEqual(inBox);                     // not moved by escapeOverlap
    input.kbY = 1; run(pc, objs, 1.5);                 // walks out east
    expect(pc.pos.x).toBeGreaterThan(cab.max.x + PLAYER.RADIUS - FEEL.BODY_SLACK);
    input.kbY = -1; run(pc, objs, 1.5);                // and back west: now it is solid
    expect(pc.pos.x).toBeGreaterThan(cab.max.x + PLAYER.RADIUS - FEEL.BODY_SLACK - 0.02);
    input.kbY = 0; pc.teleport('3F', inBox); run(pc, objs, 0.1);   // teleport (caught → hold seat) into it again
    expect(pc.pos).toEqual(inBox);
  });

  it('a seated player only turns the head, with lower eyes (T5-82)', () => {
    const layoutCam = { y: 0, position: { set(_x: number, y: number) { layoutCam.y = y; } }, rotation: { order: '', set() {} } };
    const input = new InputState(), objs = new LocalObjects(layout.floors), pc = new PlayerController(layout, layoutCam as never, input, objs, { floor: '3F', pos: out, yaw: east });
    input.kbY = 1; pc.seated = true; input.addLook(0.4, 0);
    const from = { ...pc.pos };
    for (let k = 0; k < 40; k++) pc.lookAround(1 / 30);
    expect(pc.pos).toEqual(from);
    expect(pc.yaw).toBeCloseTo(east + 0.4, 3);
    expect(layoutCam.y - f3.y).toBeCloseTo(1.2, 1);
  });

  it('a new box list (floor change) rebuilds the grid', () => {
    const { pc, objs, input } = make(out, east);
    let list = [box(0, 0, 0.1, 0.1, 0, 1)];
    pc.setTerrain({ ...terrain([]), colliders: () => list });
    run(pc, objs, 0.1);
    list = [cab];
    input.kbY = 1; run(pc, objs, 2);
    expect(pc.pos.x).toBeLessThan(cab.min.x - PLAYER.RADIUS + FEEL.BODY_SLACK + 0.02);
  });
});
