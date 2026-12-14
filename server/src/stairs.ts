// 계단실 높이 판정(T5-31). 계단실은 층 라벨(floor)이 같은 자리에서 바뀐다:
// 입구 = 그 층, 서쪽 올라가는 계단 = 아래층, 동쪽 내려가는 계단 = 위층, 층참 = L 노드 층(반층 방이 붙었으면 아래층, 아니면 위층) — 클라 world stairLink 와 같다.
// 그래서 같은 자리에 선 교무부장님과 학생의 floor 가 다를 수 있고(경계 바로 앞뒤), 같은 floor 라도 위·아래 층참처럼 높이가 3.6m 다를 수 있다.
// 시야·잡기는 floor 가 같은지 대신 이 모듈로 '같은 공간인가'(바로 위·아래 층이면 같은 계단실 안 + 발 높이 차)를 본다.
import { LAYOUT } from '@sehwa/shared/constants';
import { FLOOR_INDEX, getFloor, pointLevel, stairAt, stairZone } from '@sehwa/shared/layout';
import type { FloorId, Layout, Vec2 } from '@sehwa/shared/types';

/** floor 와 그 층 바닥에서 잰 발 높이 힌트(lvl: 직전 높이, 층참처럼 자리만으로 못 정할 때 고르는 데 쓴다) */
export interface Body { floor: FloorId; pos: Vec2; lvl?: number }

/** 시야가 닿는 발 높이 차: 층참(±1.8m)과 바로 아래·위 입구·계단은 보이고, 위·아래 층참끼리(3.6m, 층참 바닥이 가림)는 안 보인다 */
export const SEE_DY = LAYOUT.MEZZ_DY + 0.2;
/** 잡기가 닿는 발 높이 차(계단 몇 단 위·아래까지) */
export const CATCH_DY = 1.2;

/** 그 층 바닥에서 잰 발 높이(m). 자리만으로 못 정하면(그 층이 위·아래 층참을 다 가짐) lvl 부호로, lvl 도 없으면 0 */
export function bodyLevel(layout: Layout, b: Body): number {
  const l = pointLevel(layout, b.floor, b.pos, b.lvl);
  return Number.isNaN(l) ? (b.lvl ?? 0) : l;
}

/** 월드 절대 발 높이 */
export function footY(layout: Layout, b: Body): number {
  return getFloor(layout, b.floor).y + bodyLevel(layout, b);
}

/** pos 가 floor 의 계단실 사각형 안인가 */
export function inStairs(layout: Layout, floor: FloorId, pos: Vec2): boolean {
  const fl = layout.floors.find((f) => f.id === floor);
  return !!fl && !!stairAt(fl, pos);
}

/**
 * a·b 가 시야·잡기를 따질 만한 같은 공간인가.
 * 같은 층: 어느 쪽도 계단실이 아니면 true(벽은 부르는 쪽이 본다), 계단실이 끼면 발 높이 차 ≤ maxDy.
 * 바로 위·아래 층: 둘 다 같은 계단실 사각형 안(층 라벨 경계 양쪽)이고 발 높이 차 ≤ maxDy. 그 밖은 false.
 */
export function sameSpace(layout: Layout, a: Body, b: Body, maxDy: number): boolean {
  if (a.floor === b.floor) {
    if (!inStairs(layout, a.floor, a.pos) && !inStairs(layout, b.floor, b.pos)) return true;
    return Math.abs(footY(layout, a) - footY(layout, b)) <= maxDy + 1e-6;
  }
  if (Math.abs(FLOOR_INDEX[a.floor] - FLOOR_INDEX[b.floor]) !== 1) return false;
  const fa = layout.floors.find((f) => f.id === a.floor), fb = layout.floors.find((f) => f.id === b.floor);
  const sa = fa && stairAt(fa, a.pos), sb = fb && stairAt(fb, b.pos);
  if (!sa || !sb || Math.abs(sa.x0 - sb.x0) > 0.01 || Math.abs(sa.z0 - sb.z0) > 0.01) return false;
  return Math.abs(footY(layout, a) - footY(layout, b)) <= maxDy + 1e-6;
}

/**
 * 층이 다른 길 구간(계단실 U↔L↔D)을 걷는 중, 지금 자리가 그 다음 점(to)과 같은 계단 구역에 들어섰으면 to 의 층으로 라벨을 옮긴다.
 * 도착할 때까지 옛 층으로 두면 같은 자리 학생(클라는 구역 경계에서 층을 바꾼다)과 층이 어긋나 못 보고 못 잡는다(T5-31). null = 그대로
 */
export function stairRelabel(layout: Layout, cur: FloorId, pos: Vec2, to: { floor: FloorId; pos: Vec2 }): FloorId | null {
  if (to.floor === cur || Math.abs(FLOOR_INDEX[to.floor] - FLOOR_INDEX[cur]) !== 1) return null;
  const fl = layout.floors.find((f) => f.id === to.floor);
  const st = fl && stairAt(fl, to.pos);
  if (!st) return null;
  const zt = stairZone(st, to.pos), zp = stairZone(st, pos);
  return zt !== null && zt !== 'entry' && zp === zt ? to.floor : null;
}

/**
 * 학생 발 높이 따라가기(서버 Room): 새 pose(f,pos)의 그 층 기준 높이. 층참처럼 자리만으로 못 정하면 직전 높이(prevF 기준 prevLvl)를
 * 새 층 바닥 기준으로 옮겨 가까운 쪽을 고른다
 */
export function trackLevel(layout: Layout, prevF: FloorId, prevLvl: number, f: FloorId, pos: Vec2): number {
  const yp = layout.floors.find((q) => q.id === prevF)?.y, yn = layout.floors.find((q) => q.id === f)?.y;
  const hint = yp === undefined || yn === undefined ? prevLvl : prevLvl + yp - yn;
  const l = pointLevel(layout, f, pos, hint);
  return Number.isNaN(l) ? 0 : l;
}
