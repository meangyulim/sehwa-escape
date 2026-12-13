// 순수 2D 충돌: 원(플레이어) vs 선분(벽·닫힌 문·책상). three 의존 없음.
import { classroomSeats } from '@sehwa/shared/layout';
import { SEAT } from '@sehwa/shared/constants';
import type { FloorLayout, Rect, Segment, Vec2 } from '@sehwa/shared/types';
import { FEEL } from './tuning';

export function closestOnSegment(p: Vec2, s: Segment): Vec2 {
  const dx = s.b.x - s.a.x, dz = s.b.z - s.a.z;
  const len2 = dx * dx + dz * dz;
  const t = len2 < 1e-12 ? 0 : Math.max(0, Math.min(1, ((p.x - s.a.x) * dx + (p.z - s.a.z) * dz) / len2));
  return { x: s.a.x + dx * t, z: s.a.z + dz * t };
}

/** 원 (pos, r) 이 선분에 파고들었으면 밀어낸다. 몇 번 반복해 모서리·좁은 틈을 푼다. */
export function resolveCircle(pos: Vec2, r: number, segs: readonly Segment[]): Vec2 {
  let x = pos.x, z = pos.z;
  for (let it = 0; it < 4; it++) {
    let moved = false;
    for (const s of segs) {
      const minx = Math.min(s.a.x, s.b.x) - r, maxx = Math.max(s.a.x, s.b.x) + r;
      if (x < minx || x > maxx) continue;
      const minz = Math.min(s.a.z, s.b.z) - r, maxz = Math.max(s.a.z, s.b.z) + r;
      if (z < minz || z > maxz) continue;
      const c = closestOnSegment({ x, z }, s);
      let nx = x - c.x, nz = z - c.z;
      const d = Math.hypot(nx, nz);
      if (d >= r - 1e-6) continue;
      if (d < 1e-6) {   // 선분 위에 정확히 올라탐 → 선분의 수직 방향으로
        nx = -(s.b.z - s.a.z); nz = s.b.x - s.a.x;
        const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
        x += nx * r; z += nz * r;
      } else { x += (nx / d) * (r - d); z += (nz / d) * (r - d); }
      moved = true;
    }
    if (!moved) break;
  }
  return { x, z };
}

/** pos 에서 delta 만큼 이동. 하위 단계로 쪼개 얇은 벽을 뚫지 않고, 벽을 따라 미끄러진다. */
export function moveCircle(pos: Vec2, delta: Vec2, r: number, segs: readonly Segment[]): Vec2 {
  const dist = Math.hypot(delta.x, delta.z);
  const n = Math.max(1, Math.ceil(dist / Math.min(FEEL.STEP, r * 0.5)));
  let p = pos;
  for (let i = 0; i < n; i++) p = resolveCircle({ x: p.x + delta.x / n, z: p.z + delta.z / n }, r, segs);
  return p;
}

/** 원 (p, r) 이 어떤 선분에라도 파고들어 있나(맞닿음은 아님) */
export function overlaps(p: Vec2, r: number, segs: readonly Segment[]): boolean {
  for (const s of segs) {
    const c = closestOnSegment(p, s);
    if (Math.hypot(p.x - c.x, p.z - c.z) < r - 1e-3) return true;
  }
  return false;
}

/** 겹친 충돌체 안에서 시작했을 때(서버 좌석 자리 = 의자 자리가 책상 상자 안, 닫힌 문이 몸 위로 등) 가장 가까운 빈 자리.
 *  resolveCircle 은 상자 안의 원을 가장 가까운 변 '안쪽'으로 밀어 갇히게 하므로 따로 찾는다. 겹치지 않았거나 못 찾으면 그대로. */
export function escapeOverlap(pos: Vec2, r: number, segs: readonly Segment[], maxR = 1.5): Vec2 {
  const near = segs.filter((s) => {
    const c = closestOnSegment(pos, s);
    return Math.hypot(pos.x - c.x, pos.z - c.z) < maxR + r;
  });
  if (!overlaps(pos, r, near)) return pos;
  const N = 32;
  for (let d = 0.05; d <= maxR + 1e-9; d += 0.05) {
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      const p = { x: pos.x + Math.cos(a) * d, z: pos.z + Math.sin(a) * d };
      if (!overlaps(p, r, near)) return p;
    }
  }
  return pos;
}

export function rectSegments(r: Rect): Segment[] {
  const a = { x: r.x0, z: r.z0 }, b = { x: r.x1, z: r.z0 }, c = { x: r.x1, z: r.z1 }, d = { x: r.x0, z: r.z1 };
  return [{ a, b }, { a: b, b: c }, { a: c, b: d }, { a: d, b: a }];
}

/** 교실 책상 충돌(책상 위로는 못 올라간다). 월드가 놓는 책상과 같은 classroomSeats 결과. */
export function deskSegments(floor: FloorLayout): Segment[] {
  const out: Segment[] = [];
  for (const room of floor.rooms) {
    if (room.type !== 'classroom') continue;
    for (const s of classroomSeats(room.rect)) {
      out.push(...rectSegments({
        x0: s.desk.x - SEAT.DESK_D / 2, x1: s.desk.x + SEAT.DESK_D / 2,
        z0: s.desk.z - SEAT.DESK_W / 2, z1: s.desk.z + SEAT.DESK_W / 2,
      }));
    }
  }
  return out;
}
