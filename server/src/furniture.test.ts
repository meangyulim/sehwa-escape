// T3-52: 교무부장님도 가구를 돌아서 다닌다. 실제 건물 + data/footprints.json(서버 LAYOUT) 으로
//  ① 전 층 순찰 지점이 가운데 복도에서 오가는 길로 모두 이어지고(= 모든 쌍 사이 길 있음) 그 길이 가구·벽을 가로지르지 않는다
//  ② 은신처마다 잡기 거리(CATCH_DIST) 안까지 다가갈 수 있다 ③ 두뇌가 실제로 걸어도 가구 안으로 들어가지 않는다
//  ④ 시야: 키 큰 가구만 가리고, 낮은 가구는 통과, 가구 속에 숨은 대상은 그 가구가 가리지 않는다.
import { describe, expect, it } from 'vitest';
import building from '../../data/building.json';
import { CHASER } from '@sehwa/shared/constants';
import { buildLayout, findPath, getFloor, segmentsBlock, stairAt, type PathPoint } from '@sehwa/shared/layout';
import type { BuildingDef, FloorId, Footprint, Layout, Vec2 } from '@sehwa/shared/types';
import { chaserSees, createChaser, stepChaser, type ChaserState } from './chaser';
import { LAYOUT } from './data';
import { FURN, crossesFurniture, detour, furnitureBlocksSight, furnitureReachable, insideFurniture, warmFurniture } from '@sehwa/shared/furniture';

const NO_PATROL = new Set(['locked', 'elevator']);
/** 걸은 길이 가구 발자국 안쪽(가장자리 0.15m 를 뺀)이나 벽을 지나는 첫 구간. 계단실·층이 바뀌는 구간은 본다 대상이 아니다 */
function badLeg(layout: Layout, f: FloorId, path: PathPoint[]): string | null {
  const fl = getFloor(layout, f);
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1]!, b = path[i]!;
    if (a.floor !== f || b.floor !== f || stairAt(fl, a.pos) || stairAt(fl, b.pos)) continue;
    const leg = `(${a.pos.x.toFixed(2)},${a.pos.z.toFixed(2)})→(${b.pos.x.toFixed(2)},${b.pos.z.toFixed(2)})`;
    if (crossesFurniture(layout, f, a.pos, b.pos, 0.15)) return `가구 ${leg}`;
    if (segmentsBlock(fl.walls, a.pos, b.pos)) return `벽 ${leg}`;
  }
  return null;
}
const hubOf = (layout: Layout, f: FloorId): PathPoint => {
  const corr = layout.nav.filter((n) => n.floor === f && n.pos.z === 0 && !n.dy);
  return { floor: f, pos: corr[Math.floor(corr.length / 2)]!.pos };
};

describe('furniture data', () => {
  it('every floor has footprints and the server layout carries them', () => {
    for (const fl of LAYOUT.floors) expect(LAYOUT.furniture?.[fl.id]?.length ?? 0, fl.id).toBeGreaterThan(0);
  });
  it('a layout without furniture is left alone', () => {
    const plain = buildLayout(building as unknown as BuildingDef);
    const p = findPath(plain, { floor: '3F', pos: { x: 12, z: 6 } }, { floor: '3F', pos: { x: 17, z: 3 } })!;
    expect(detour(plain, p)).toEqual(p);
    expect(furnitureBlocksSight(plain, '3F', { x: 0, z: 0 }, { x: 100, z: 0 })).toBe(false);
  });
});

describe('patrol points stay connected around furniture (T3-52 ③)', () => {
  for (const fl of LAYOUT.floors) {
    it(`${fl.id}: hub → every patrol point → hub, never through furniture or walls`, () => {
      const hub = hubOf(LAYOUT, fl.id);
      const roomOf = (p: Vec2) => fl.rooms.find((r) => p.x > r.rect.x0 && p.x < r.rect.x1 && p.z > r.rect.z0 && p.z < r.rect.z1);
      const fails: string[] = [];
      let n = 0;
      for (const q of LAYOUT.nav) {
        if (q.floor !== fl.id || NO_PATROL.has(roomOf(q.pos)?.type ?? '')) continue;
        n++;
        const there = findPath(LAYOUT, hub, { floor: fl.id, pos: q.pos, dy: q.dy });
        if (!there) { fails.push(`길 없음 → ${q.id}`); continue; }
        const go = detour(LAYOUT, there);
        const end = go[go.length - 1]!;
        if (Math.hypot(end.pos.x - q.pos.x, end.pos.z - q.pos.z) > FURN.SNAP_MAX) fails.push(`멀리 멈춤 ${q.id}`);
        const e1 = badLeg(LAYOUT, fl.id, go);
        if (e1) fails.push(`→${q.id} ${e1}`);
        const back = findPath(LAYOUT, { ...end, dy: q.dy }, hub);
        if (!back) { fails.push(`돌아올 길 없음 ${q.id}`); continue; }
        const e2 = badLeg(LAYOUT, fl.id, detour(LAYOUT, back));
        if (e2) fails.push(`←${q.id} ${e2}`);
      }
      expect(n).toBeGreaterThan(0);
      expect(fails).toEqual([]);
    });
  }

  it('every hiding spot can be approached within catch distance', () => {
    const fails: string[] = [];
    for (const fl of LAYOUT.floors) {
      const hub = hubOf(LAYOUT, fl.id);
      for (const h of fl.hideSpots) {
        const p = findPath(LAYOUT, hub, { floor: fl.id, pos: h.pos });
        if (!p) { fails.push(`${h.id} 길 없음`); continue; }
        const d = detour(LAYOUT, p), end = d[d.length - 1]!.pos;
        const gap = Math.hypot(end.x - h.pos.x, end.z - h.pos.z);
        const bad = badLeg(LAYOUT, fl.id, d);
        if (bad || gap > CHASER.CATCH_DIST || segmentsBlock(fl.walls, end, h.pos)) fails.push(`${h.id} ${bad ?? ''} 거리 ${gap.toFixed(2)}`);
      }
    }
    expect(fails).toEqual([]);
  });

  it('nav links that crossed furniture are rerouted (raw graph vs detour)', () => {
    let raw = 0, left = 0;
    const byId = new Map(LAYOUT.nav.map((n) => [n.id, n]));
    for (const a of LAYOUT.nav) for (const id of a.links) {
      const b = byId.get(id)!;
      if (b.floor !== a.floor || a.id > b.id || !crossesFurniture(LAYOUT, a.floor, a.pos, b.pos, 0.15)) continue;
      raw++;
      // 가구 안 노드에서는 출발하지 않는다(교무부장님은 그 노드 대신 가장 가까운 빈 자리에 선다)
      const start = insideFurniture(LAYOUT, a.floor, a.pos) ? detour(LAYOUT, [{ floor: b.floor, pos: b.pos }, { floor: a.floor, pos: a.pos }]).at(-1)!.pos : a.pos;
      if (badLeg(LAYOUT, a.floor, detour(LAYOUT, [{ floor: a.floor, pos: start }, { floor: b.floor, pos: b.pos }]))) left++;
    }
    expect(raw).toBeGreaterThan(0);   // 그래프만으로는 가구를 가로지른다(T3-49 발견 ⑥)
    expect(left).toBe(0);
  });
});

describe('the chaser brain walks around desks (T3-52 ②)', () => {
  it('crossing a classroom between desk rows never enters a desk', () => {
    // 3층 2-1반: 책상 줄 사이 통로(z≈5.25)에서 맞은편 뒤쪽 구석으로 — 직선이면 책상 줄을 가로지른다
    const from = { x: 10.6, z: 5.25 }, to = { x: 18.0, z: 3.6 };
    expect(crossesFurniture(LAYOUT, '3F', from, to, 0.15)).toBe(true);
    let s: ChaserState = createChaser('3F', from, 1);
    s.tasks = [{ k: 'go', to: { floor: '3F', pos: to }, fast: false, path: null }, { k: 'look', left: 100 }];
    let prev = s.pos;
    for (let i = 0; i < 200 && s.tasks[0]?.k === 'go'; i++) {
      s = stepChaser(s, { layout: LAYOUT, players: [], dt: 0.05 }).state;
      expect(crossesFurniture(LAYOUT, '3F', prev, s.pos, 0.15), `tick ${i} (${s.pos.x.toFixed(2)},${s.pos.z.toFixed(2)})`).toBe(false);
      prev = s.pos;
    }
    expect(Math.hypot(s.pos.x - to.x, s.pos.z - to.z)).toBeLessThan(0.05);
  });
});

describe('sight through furniture (T3-52 ②: low furniture is see-through, hiding rule kept)', () => {
  const base = buildLayout(building as unknown as BuildingDef);
  const withBox = (box: Footprint): Layout => ({ ...base, furniture: { '3F': [box] } });
  const eye = createChaser('3F', { x: 36, z: 0 }, 1, 0);   // 복도, +x 를 본다
  const P = { id: 1, floor: '3F' as const, pos: { x: 44, z: 0 }, state: 'free' as const };

  it('a tall cabinet in between hides the student, a low desk does not', () => {
    expect(chaserSees(withBox({ x0: 39.5, z0: -0.5, x1: 40.5, z1: 0.5, h: 1.8 }), eye, P)).toBe(false);
    expect(chaserSees(withBox({ x0: 39.5, z0: -0.5, x1: 40.5, z1: 0.5, h: FURN.SIGHT_H - 0.01 }), eye, P)).toBe(true);
    expect(chaserSees(withBox({ x0: 39.5, z0: -0.5, x1: 40.5, z1: 0.5, h: 0.8 }), eye, P)).toBe(true);
    expect(chaserSees(withBox({ x0: 39.5, z0: 0.6, x1: 40.5, z1: 1.2, h: 1.8 }), eye, P)).toBe(true);   // 옆으로 비껴 있음
  });

  it('a student stepping into the furniture is not hidden by that furniture itself; once hidden only the open rule finds them (T3-69)', () => {
    const lay = withBox({ x0: 43.5, z0: -0.5, x1: 44.5, z1: 0.5, h: 1.8 });
    const chasing = { ...eye, mode: 'CHASE' as const, target: 1 };
    expect(chaserSees(lay, eye, P)).toBe(true);
    expect(chaserSees(lay, chasing, { ...P, state: 'hidden' })).toBe(false);
    expect(chaserSees(lay, eye, { ...P, state: 'hidden' })).toBe(false);
  });
});

// T3-10 ⑤: 서버 틱이 길찾기로 튀지 않게 — 못 가는 칸 쌍은 연결 덩어리로 바로 거르고, 층 격자는 시작 때 미리 만든다
describe('furniture path cost guards (T3-10 ⑤)', () => {
  const hub = hubOf(LAYOUT, '3F');
  const car = LAYOUT.floors.find((f) => f.id === '3F')!.rooms.find((r) => r.type === 'elevator')!.rect, elev = { x: (car.x0 + car.x1) / 2, z: -6 };   // 3층 엘리베이터 칸 안(사방이 벽 — 교무부장님은 들어가지 않는다)
  it('reachability: corridor ↔ classroom yes, corridor ↔ walled elevator car no', () => {
    const room = LAYOUT.floors.find((f) => f.id === '3F')!.rooms.find((r) => r.type === 'classroom')!;
    expect(furnitureReachable(LAYOUT, '3F', hub.pos, { x: (room.rect.x0 + room.rect.x1) / 2, z: room.rect.z1 - 0.6 })).toBe(true);
    expect(furnitureReachable(LAYOUT, '3F', hub.pos, elev)).toBe(false);
  });
  it('an unreachable leg is left as is (no whole-floor search) and the answer does not change after warm-up', () => {
    const leg: PathPoint[] = [hub, { floor: '3F', pos: elev }];
    expect(detour(LAYOUT, leg)).toEqual(leg);
    const p = findPath(LAYOUT, hub, { floor: '3F', pos: { x: 12, z: 6 } })!;
    const before = detour(LAYOUT, p);
    warmFurniture(LAYOUT);
    expect(detour(LAYOUT, p)).toEqual(before);
    expect(FURN.MAX_EXPAND).toBeGreaterThan(0);
  });
});
