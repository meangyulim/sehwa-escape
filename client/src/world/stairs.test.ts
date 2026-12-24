// T3-1c: shared nav 의 계단 경로(층이 바뀌는 노드)가 월드 stairLink 가 층을 바꾸는 자리와 같은지.
// nav 경로를 따라 걸으면서 월드 규칙(stairGroundRel → stairLinkRel, controller 와 같은 순서)으로 층을 바꿔 보고,
// 각 경로 점에서 걸은 층이 그 점의 nav floor 와 같아야 한다.
import { describe, expect, it } from 'vitest';
import building from '../../../data/building.json';
import { LAYOUT, WORLD } from '@sehwa/shared/constants';
import { FLOOR_INDEX, buildLayout, findPath, getFloor, stairGeom } from '@sehwa/shared/layout';
import type { BuildingDef, FloorId, FloorLayout, Rect } from '@sehwa/shared/types';
import { makeStairInfo, stairGroundRel, stairLinkRel, type StairInfo } from './stairs';

const layout = buildLayout(building as unknown as BuildingDef);
const byIndex = [...layout.floors].sort((a, b) => FLOOR_INDEX[a.id] - FLOOR_INDEX[b.id]);
const neighbour = (f: FloorId, d: 1 | -1): FloorLayout | null => byIndex[byIndex.findIndex((q) => q.id === f) + d] ?? null;

// floor.ts 와 같은 판정
const hasStairAt = (f: FloorLayout | null, x: number): boolean => !!f && f.stairs.some((q) => Math.abs((q.x0 + q.x1) / 2 - x) < 0.01);
const mezzAt = (f: FloorLayout | null, x: number): boolean => !!f && f.rooms.some((q) => q.dy !== undefined && q.doors.some((d) => d.pos.x > x - 1.5 && d.pos.x < x + 1.5));
function infoOf(f: FloorId, s: Rect): StairInfo {
  const fl = getFloor(layout, f), cx = (s.x0 + s.x1) / 2;
  return makeStairInfo(s, hasStairAt(neighbour(f, 1), cx), hasStairAt(neighbour(f, -1), cx), mezzAt(fl, cx), !mezzAt(neighbour(f, -1), cx));
}

/** a → b 로 걸으며 층을 바꾼다. 반환: 도착 층, 층 바닥 기준 발 높이 */
function walk(f: FloorId, rel: number, a: { x: number; z: number }, b: { x: number; z: number }, arrive?: (f: FloorId, s: Rect, x: number, z: number, rel: number) => void): { f: FloorId; rel: number } {
  const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.05));
  for (let i = 1; i <= n; i++) {
    const x = a.x + ((b.x - a.x) * i) / n, z = a.z + ((b.z - a.z) * i) / n;
    const s = getFloor(layout, f).stairs.find((q) => x >= q.x0 && x <= q.x1 && z >= q.z0 && z <= q.z1);
    if (!s) { rel = 0; continue; }
    const info = infoOf(f, s);
    rel = stairGroundRel(info, x, z, rel);
    const link = stairLinkRel(info, x, z, rel);
    if (link === 'up') { f = neighbour(f, 1)!.id; rel -= WORLD.FLOOR_H; }
    else if (link === 'down') { f = neighbour(f, -1)!.id; rel += WORLD.FLOOR_H; }
    if (link) arrive?.(f, s, x, z, rel);
  }
  return { f, rel };
}

describe('stair nav nodes match the world stairLink (T3-1c)', () => {
  it('client stair dimensions come from shared', () => {
    const s = getFloor(layout, '3F').stairs[0]!, g = stairGeom(s), info = infoOf('3F', s);
    expect(info.zE0).toBeCloseTo(g.zEntry); expect(info.zE1).toBeCloseTo(g.zLand); expect(info.dy).toBe(LAYOUT.MEZZ_DY);
  });

  it('walking every stair path up and down changes floor exactly where the nav path does', () => {
    let checked = 0, seen = 0;
    // 그 층에 있던 조원에게는 방금 나타난 학생이다: 앞선 발 높이를 몰라도 같은 높이에 그려야 한다(T5-106)
    const arrive = (f: FloorId, s: Rect, x: number, z: number, rel: number) => { seen++; expect(stairGroundRel(infoOf(f, s), x, z), `first seen on ${f} @${x.toFixed(1)},${z.toFixed(1)}`).toBeCloseTo(rel, 1); };
    for (let i = 0; i + 1 < byIndex.length; i++) {
      const lo = byIndex[i]!, hi = byIndex[i + 1]!;
      for (const s of lo.stairs) {
        const t = hi.stairs.find((q) => Math.abs(q.x0 - s.x0) < 1e-6);
        if (!t) continue;
        const a = { floor: lo.id, pos: { x: stairGeom(s).cx, z: stairGeom(s).zEntryNode } };
        const b = { floor: hi.id, pos: { x: stairGeom(t).cx, z: stairGeom(t).zEntryNode } };
        for (const [from, to] of [[a, b], [b, a]] as const) {
          const p = findPath(layout, from, to)!;
          expect(p, `${from.floor}->${to.floor} @${a.pos.x}`).not.toBeNull();
          expect(p.length).toBeLessThanOrEqual(7);   // 시작 · S → U → L → D → S ·끝 (계단 밖으로 돌아가지 않음)
          let cur = { f: from.floor as FloorId, rel: 0 };
          for (let k = 1; k < p.length; k++) {
            cur = walk(cur.f, cur.rel, p[k - 1]!.pos, p[k]!.pos, arrive);
            expect(cur.f, `${from.floor}->${to.floor} @${a.pos.x} point ${k}`).toBe(p[k]!.floor);
          }
          expect(Math.abs(cur.rel)).toBeLessThan(1e-6);   // 도착 층 바닥에 선다
          checked++;
        }
      }
    }
    expect(checked).toBeGreaterThan(20);
    expect(seen).toBe(checked);
  });

  it('top-floor stair (no up flight) never raises or drops the player on the closed west side (T3-51)', () => {
    const top = makeStairInfo({ x0: 10, x1: 13, z0: -7.5, z1: -1.5 }, false, true, false, true);
    const { cx, zE0, zE1 } = top;
    for (let z = zE0 - 0.05; z > top.z0; z -= 0.1) expect(stairGroundRel(top, cx - 0.7, z, 0), `west z=${z}`).toBe(0);
    expect(stairGroundRel(top, cx - 0.7, zE1 - 0.5, 0)).toBe(0);                 // 층참 서쪽도 구덩이로 떨어지지 않는다
    expect(stairGroundRel(top, cx + 0.7, zE1 + 0.1)).toBeLessThan(-1);            // 동쪽(내려가는 계단) 끝은 정상
    expect(stairLinkRel(top, cx - 0.7, zE1 - 0.5, 0)).toBeNull();                 // 위로 가는 층 전환 없음
    expect(stairLinkRel(top, cx - 0.7, zE1 - 0.5, 5)).toBeNull();
  });
});
