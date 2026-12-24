import { describe, expect, it } from 'vitest';
import building from '../../../data/building.json';
import puzzles from '../../../data/puzzles.json';
import { buildLayout, findPath, getFloor, getRoom, roomCenter, type PathPoint } from '@sehwa/shared/layout';
import { memoSkeleton, memoView } from '@sehwa/shared/memo';
import type { BuildingDef, PuzzleDef } from '@sehwa/shared/types';
import footprints from '../../../data/footprints.json';
import { crossesFurniture, loadFootprints } from '@sehwa/shared/furniture';
import { Route, goalRooms, tidyPath } from './wayGoal';

const layout = buildLayout(building as unknown as BuildingDef);
const SKEL = memoSkeleton((puzzles as unknown as { puzzles: PuzzleDef[] }).puzzles);
const goal = (team: number, solved: string[], keys: string[] = [], hand: string[] = [], mates: string[] = []) => goalRooms(memoView({ team, solved, keys }, SKEL).now, SKEL, team, (id) => hand.includes(id), new Set(mates), '1f-door-main');

describe('길잡이가 가리키는 방 (T5-110)', () => {
  it('처음에는 시작 교실, 그다음은 단서가 있는 방, 단서가 손에 들어오면 푸는 방', () => {
    expect(goal(1, [])).toEqual(['3-1']); expect(goal(4, [])).toEqual(['3-4']);
    expect(goal(1, ['p-5f-locker'])).toEqual(['4f-council']);
    expect(goal(1, ['p-5f-locker'], [], ['p-4f-piano'])).toEqual(['4f-music']);
  });
  it('종이로 손에 든 단서는 바로 푸는 방으로', () => { expect(goal(1, ['p-5f-locker', 'p-4f-piano'])).toEqual(['m45-hall']); });
  it('동시 스위치는 조원이 없는 쪽으로', () => {
    expect(goal(2, ['p-5f-locker']).sort()).toEqual(['1-5', '2-3']);
    expect(goal(2, ['p-5f-locker'], [], [], ['2-3'])).toEqual(['1-5']);
    expect(goal(2, ['p-5f-locker'], [], [], ['2-3', '1-5']).sort()).toEqual(['1-5', '2-3']);
  });
  it('열쇠 셋이 모이면 현관', () => { expect(goal(1, ['p-5f-locker'], ['A', 'B', 'C'])).toEqual(['1f-door-main']); });
  it('모든 조의 모든 단계에 갈 방이 있고 길이 이어진다', () => {
    for (let team = 1; team <= 10; team++) {
      const solved: string[] = [];
      for (let n = 0; n < 12; n++) {
        const now = memoView({ team, solved, keys: [] }, SKEL).now; if (now?.kind !== 'row') break;
        for (const id of [...goal(team, solved), ...goal(team, solved, [], [now.row.id])]) { const r = getRoom(layout, id)!; expect(findPath(layout, { floor: '5F', pos: { x: 40, z: 0 } }, { floor: r.floor, pos: roomCenter(r), dy: r.dy ?? 0 }), id).not.toBeNull(); }
        solved.push(now.row.id);
      }
      expect(solved.length).toBeGreaterThan(5);
    }
  });
});
describe('길 따라가기', () => {
  const high = (p: PathPoint) => getFloor(layout, p.floor).y + (p.dy ?? 0);
  const find = (from: PathPoint, id: string) => { const r = getRoom(layout, id)!; return findPath(layout, from, { floor: r.floor, pos: roomCenter(r), dy: r.dy ?? 0 }); };
  it('길을 따라 걷는 동안 다시 찾지 않고, 남은 길은 줄어든다', () => {
    const w = new Route(find, high), me: PathPoint = { floor: '5F', pos: { x: 40, z: 0 }, dy: 0 };
    let last = w.step(.05, me, ['4f-council']).length;
    for (let x = 40; x < 74; x += .2) { const p = w.step(.05, { ...me, pos: { x, z: .4 } }, ['4f-council']); expect(p.length).toBeLessThanOrEqual(last); last = p.length; }
    expect(w.finds).toBe(1); expect(last).toBeLessThan(25);
  });
  it('길에서 벗어나 머물면 다시 찾는다', () => {
    const w = new Route(find, high); w.step(.05, { floor: '5F', pos: { x: 40, z: 0 }, dy: 0 }, ['4f-council']);
    for (let i = 0; i < 20; i++) w.step(.05, { floor: '5F', pos: { x: 20, z: 0 }, dy: 0 }, ['4f-council']);
    expect(w.finds).toBe(2);
  });
  it('계단실: 강당에서 3층으로 내려가는 동안 한 바퀴를 건너뛰지 않는다', () => {
    const w = new Route(find, high), r = getRoom(layout, 'm45-hall')!, full = find({ floor: '4F', pos: { x: 15.2, z: -8.3 }, dy: r.dy! }, '2-3')!;
    let rest = w.step(.05, full[0]!, ['2-3']).length;
    for (let i = 1; i < full.length; i++) {      // 길을 0.25m 씩 따라 걷는다: 남은 점은 하나씩만 준다
      const a = full[i - 1]!, b = full[i]!, len = Math.hypot(b.pos.x - a.pos.x, b.pos.z - a.pos.z), ya = high(a), yb = high(b);
      for (let s = 0; s < len; s += .25) {
        const k = s / len, y = ya + (yb - ya) * k, me: PathPoint = { floor: a.floor, pos: { x: a.pos.x + (b.pos.x - a.pos.x) * k, z: a.pos.z + (b.pos.z - a.pos.z) * k }, dy: y - getFloor(layout, a.floor).y };
        const n = w.step(.05, me, ['2-3']).length; expect(rest - n, `${a.floor} ${me.pos.x.toFixed(1)},${me.pos.z.toFixed(1)}`).toBeLessThanOrEqual(2); rest = n;
      }
    }
    expect(w.finds).toBe(1);
  });
  it('갈 곳이 바뀌면 바로 새 길, 없으면 빈 길. 두 방이면 가까운 쪽', () => {
    const w = new Route(find, high), me: PathPoint = { floor: '3F', pos: { x: 70, z: 0 }, dy: 0 };
    expect(w.step(.05, me, [])).toEqual([]);
    const p = w.step(.05, me, ['2-3', '1-5']); expect(p.at(-1)!.pos.x).toBeGreaterThan(55);
  });
});
describe('방 안에서는 책상을 돌아 문으로 (tidyPath)', () => {
  const full = { ...layout, furniture: loadFootprints(footprints as never) };
  const prints = (r: { floor: string; rect: { x0: number; x1: number; z0: number; z1: number } }) => (full.furniture[r.floor as '5F'] ?? []).filter((f) => f.x1 > r.rect.x0 && f.x0 < r.rect.x1 && f.z1 > r.rect.z0 && f.z0 < r.rect.z1);
  const go = (from: PathPoint, id: string) => { const r = getRoom(layout, id)!; return tidyPath(layout, findPath(layout, from, { floor: r.floor, pos: roomCenter(r), dy: r.dy ?? 0 })!, id, prints); };
  const cross = (p: PathPoint[], room: string) => { const r = getRoom(layout, room)!.rect; for (let i = 1; i < p.length; i++) { const a = p[i - 1]!, b = p[i]!; if (a.floor !== b.floor || ![a, b].every((q) => q.pos.x >= r.x0 && q.pos.x <= r.x1 && q.pos.z >= r.z0 && q.pos.z <= r.z1)) continue; if (crossesFurniture(full, a.floor, a.pos, b.pos, .12)) return `${a.pos.x.toFixed(1)},${a.pos.z.toFixed(1)}`; } return null; };
  it('시작 교실의 어느 빈 자리에서도 책상을 지나지 않고, 방 가운데로 돌아가지 않는다', () => {
    for (const n of [1, 4, 7, 10]) {
      const r = getRoom(layout, `3-${n}`)!; let seen = 0;
      for (let x = r.rect.x0 + .7; x < r.rect.x1 - .5; x += 1.1) for (let z = r.rect.z0 + .7; z < r.rect.z1 - .5; z += .9) {
        const me: PathPoint = { floor: '5F', pos: { x, z }, dy: 0 };
        if (crossesFurniture(full, '5F', me.pos, { x: x + .01, z }, -.25)) continue;      // 책상 위
        const p = go(me, '4f-council'); expect(cross(p, r.id), `3-${n} ${x.toFixed(1)},${z.toFixed(1)}`).toBeNull(); seen++;
      }
      expect(seen).toBeGreaterThan(10);
    }
  });
  it.each([['4f-council', '4f-music'], ['4f-music', 'm45-hall'], ['2f-main-office', 'm35-cafeteria'], ['m35-cafeteria', 'm25-cafeteria'], ['m25-cafeteria', '1f-chem'], ['1f-chem', '1f-door-main'], ['2-3', '2f-main-office']])('%s 에서 %s 로', (a, b) => {
    const r = getRoom(layout, a)!; let seen = 0;
    for (let x = r.rect.x0 + .6; x < r.rect.x1 - .5; x += 1.3) for (let z = r.rect.z0 + .6; z < r.rect.z1 - .5; z += 1.2) {
      const me: PathPoint = { floor: r.floor, pos: { x, z }, dy: r.dy ?? 0 };
      if (crossesFurniture(full, r.floor, me.pos, { x: x + .01, z }, -.25)) continue;
      expect(cross(go(me, b), a), `${x.toFixed(1)},${z.toFixed(1)}`).toBeNull(); seen++;
    }
    expect(seen).toBeGreaterThan(5);
  });
  it('갈 방은 문 안쪽까지만', () => {
    const p = go({ floor: '5F', pos: { x: 40, z: 0 }, dy: 0 }, '4f-council'), r = getRoom(layout, '4f-council')!.rect, last = p.at(-1)!.pos;
    expect(last.z).toBeGreaterThan(r.z1 - 1.2); expect(p.filter((q) => q.floor === '4F' && q.pos.z < r.z1 && q.pos.x > r.x0 && q.pos.x < r.x1)).toHaveLength(1);
  });
});
