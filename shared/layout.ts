// 건물 생성기 — 클라이언트(메시)와 서버(시야·길찾기)가 공유하는 유일한 구현. ARCHITECTURE 3절.
// 순수 함수만 둔다(DOM·Node API 금지). data/building.json 을 읽는 일은 호출자가 한다.
import { LAYOUT, WORLD } from './constants';
import type {
  BuildingDef, FloorDef, FloorId, FloorLayout, HideSpot, Layout, NavNode, Rect, RoomDef, RoomLayout, Segment, Vec2,
} from './types';

export const FLOOR_INDEX: Record<FloorId, number> = { B1: -1, '1F': 0, '2F': 1, '3F': 2, '4F': 3, '5F': 4, '6F': 5 };

// 복도(z=0) 양쪽 벽과 방 안쪽 벽의 z
const Z_SOUTH_WALL = WORLD.CORRIDOR_HALF;                         // +1.5 (복도 쪽 벽)
const Z_SOUTH_BACK = WORLD.CORRIDOR_HALF + WORLD.SOUTH_DEPTH;     // +9.0 (외벽)
const Z_NORTH_WALL = -WORLD.CORRIDOR_HALF;                        // -1.5
const Z_NORTH_BACK = -(WORLD.CORRIDOR_HALF + WORLD.NORTH_DEPTH);  // -7.5

const EPS = 1e-9;

// ───────────── 기하 ─────────────

function orient(a: Vec2, b: Vec2, c: Vec2): number {
  return (b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x);
}

function properCross(p: Vec2, q: Vec2, r: Vec2, s: Vec2): boolean {
  const d1 = orient(r, s, p), d2 = orient(r, s, q), d3 = orient(p, q, r), d4 = orient(p, q, s);
  return ((d1 > EPS && d2 < -EPS) || (d1 < -EPS && d2 > EPS)) && ((d3 > EPS && d4 < -EPS) || (d3 < -EPS && d4 > EPS));
}

/** 선분 a→b 가 walls 중 하나라도 가로지르면 true. 충돌·시야·길찾기 공용. */
export function segmentsBlock(walls: readonly Segment[], a: Vec2, b: Vec2): boolean {
  for (const w of walls) if (properCross(a, b, w.a, w.b)) return true;
  return false;
}

/** 수평선(z 고정) x0..x1 에서 gaps(중심,폭)를 뺀 선분들 */
function hLineWithGaps(z: number, x0: number, x1: number, gaps: { c: number; w: number }[]): Segment[] {
  const sorted = [...gaps].sort((p, q) => p.c - q.c);
  const out: Segment[] = [];
  let cur = x0;
  for (const g of sorted) {
    const l = g.c - g.w / 2, r = g.c + g.w / 2;
    if (l > cur + EPS) out.push({ a: { x: cur, z }, b: { x: l, z } });
    cur = Math.max(cur, r);
  }
  if (x1 > cur + EPS) out.push({ a: { x: cur, z }, b: { x: x1, z } });
  return out;
}

function vSeg(x: number, z0: number, z1: number): Segment { return { a: { x, z: z0 }, b: { x, z: z1 } }; }

// ───────────── 층 생성 ─────────────

type Interval = { l: number; r: number };

/** 북쪽 방을 중심 비율 위치에 놓되, 서로·계단실과 겹치면 동쪽으로 밀고, 동쪽 끝을 넘치면 서쪽으로 되민다. */
function placeNorth(widths: number[], desired: number[], obstacles: Interval[], extent: number): Interval[] {
  const n = widths.length;
  const res: Interval[] = [];
  let prevR = 0;
  for (let i = 0; i < n; i++) {
    const w = widths[i] ?? 0;
    let l = Math.max((desired[i] ?? 0) - w / 2, prevR, 0);
    for (let guard = 0; guard < 20; guard++) {
      const hit = obstacles.find((o) => l < o.r - EPS && l + w > o.l + EPS);
      if (!hit) break;
      l = hit.r;
    }
    res.push({ l, r: l + w });
    prevR = l + w;
  }
  let nextL = extent;
  for (let i = n - 1; i >= 0; i--) {
    const cur = res[i]!;
    const w = cur.r - cur.l;
    let r = Math.min(cur.r, nextL);
    for (let guard = 0; guard < 20; guard++) {
      const hit = obstacles.find((o) => r - w < o.r - EPS && r > o.l + EPS);
      if (!hit) break;
      r = hit.l;
    }
    res[i] = { l: r - w, r };
    nextL = r - w;
  }
  return res;
}

function hideSpotsFor(room: RoomLayout, south: boolean): HideSpot[] {
  const { x0, x1, z0, z1 } = room.rect;
  const w = x1 - x0;
  const deep = (off: number) => (south ? z1 - off : z0 + off);
  const mid = (z0 + z1) / 2;
  const pts: Vec2[] = [];
  switch (room.type) {
    case 'classroom': pts.push({ x: x0 + 1.0, z: deep(0.8) }, { x: x1 - 0.6, z: deep(0.6) }); break;       // 교탁 밑, 청소도구함
    case 'wc': pts.push({ x: x0 + 1.0, z: deep(0.8) }, { x: x1 - 1.0, z: deep(0.8) }); break;             // 칸 2
    case 'lab': pts.push({ x: x0 + w / 3, z: mid }, { x: x0 + (2 * w) / 3, z: mid }); break;              // 실험대 밑 2
    case 'library': for (let k = 1; k <= 3; k++) pts.push({ x: x0 + (w * k) / 4, z: mid }); break;         // 서가 사이 3
    default: break;
  }
  return pts.map((pos, i) => ({ id: `${room.id}-h${i + 1}`, roomId: room.id, pos }));
}

/** 부분 층이면 연결되는 계단은 가장 서쪽 2개 */
function connectedStairX(fd: FloorDef, all: number[]): number[] {
  return fd.partial ? all.slice(0, 2) : all;
}

function buildFloor(fd: FloorDef, allStairX: number[]): FloorLayout {
  const sx = connectedStairX(fd, allStairX);
  const stairs: Rect[] = sx.map((c) => ({ x0: c - LAYOUT.STAIR_W / 2, x1: c + LAYOUT.STAIR_W / 2, z0: Z_NORTH_BACK, z1: Z_NORTH_WALL }));
  const extent = fd.partial && stairs.length > 0
    ? Math.max(...stairs.map((s) => s.x1)) + LAYOUT.PARTIAL_MARGIN
    : WORLD.L;

  const rooms: RoomLayout[] = [];
  const walls: Segment[] = [];
  const hideSpots: HideSpot[] = [];

  // --- 남쪽: w 비율로 길이를 채운다 ---
  const sumW = fd.south.reduce((s, r) => s + (r.w ?? 1), 0) || 1;
  const scale = extent / sumW;
  const southRooms: RoomLayout[] = [];
  let cursor = 0;
  fd.south.forEach((def, i) => {
    const x0 = cursor;
    cursor += (def.w ?? 1) * scale;
    const x1 = i === fd.south.length - 1 ? extent : cursor;   // 부동소수 오차 제거
    southRooms.push(makeRoom(def, fd.id, { x0, x1, z0: Z_SOUTH_WALL, z1: Z_SOUTH_BACK }));
  });

  // --- 북쪽: 중심 비율 + 계단실 회피 ---
  const sortedNorth = [...fd.north].sort((p, q) => (p.x ?? 0) - (q.x ?? 0));
  const widths = sortedNorth.map((d) => (d.type === 'wc' ? LAYOUT.WC_W : LAYOUT.NORTH_ROOM_W));
  const desired = sortedNorth.map((d) => (d.x ?? 0) * extent);
  const placed = placeNorth(widths, desired, stairs.map((s) => ({ l: s.x0, r: s.x1 })), extent);
  const northRooms = sortedNorth.map((def, i) => {
    const iv = placed[i]!;
    return makeRoom(def, fd.id, { x0: iv.l, x1: iv.r, z0: Z_NORTH_BACK, z1: Z_NORTH_WALL });
  });

  // --- 문 ---
  for (const r of southRooms) {
    const w = r.rect.x1 - r.rect.x0;
    const fracs = w < LAYOUT.SMALL_ROOM_W ? [0.5] : LAYOUT.DOOR_FRAC;
    for (const f of fracs) r.doors.push({ roomId: r.id, pos: { x: r.rect.x0 + w * f, z: Z_SOUTH_WALL }, isExit: false });
    if (r.type === 'exit') r.doors.push({ roomId: r.id, pos: { x: r.rect.x0 + w / 2, z: Z_SOUTH_BACK }, isExit: true });
  }
  for (const r of northRooms) {
    r.doors.push({ roomId: r.id, pos: { x: (r.rect.x0 + r.rect.x1) / 2, z: Z_NORTH_WALL }, isExit: false });
  }
  rooms.push(...southRooms, ...northRooms);

  // --- 벽 ---
  const dw = WORLD.DOOR_W;
  // 복도 남쪽 벽(문 구간 제외)
  walls.push(...hLineWithGaps(Z_SOUTH_WALL, 0, extent,
    southRooms.flatMap((r) => r.doors.filter((d) => d.pos.z === Z_SOUTH_WALL).map((d) => ({ c: d.pos.x, w: dw })))));
  // 복도 북쪽 벽(북쪽 방 문 + 계단 개구부 제외)
  walls.push(...hLineWithGaps(Z_NORTH_WALL, 0, extent, [
    ...northRooms.map((r) => ({ c: r.doors[0]!.pos.x, w: dw })),
    ...stairs.map((s) => ({ c: (s.x0 + s.x1) / 2, w: LAYOUT.STAIR_OPEN_W })),
  ]));
  // 복도 양 끝
  walls.push(vSeg(0, Z_NORTH_WALL, Z_SOUTH_WALL), vSeg(extent, Z_NORTH_WALL, Z_SOUTH_WALL));
  // 남쪽 방 사이 벽 + 외벽(탈출구 제외)
  const seen = new Set<string>();
  const addV = (x: number, z0: number, z1: number) => {
    const key = `${x.toFixed(4)}|${z0}|${z1}`;
    if (!seen.has(key)) { seen.add(key); walls.push(vSeg(x, z0, z1)); }
  };
  for (const r of southRooms) {
    addV(r.rect.x0, Z_SOUTH_WALL, Z_SOUTH_BACK);
    addV(r.rect.x1, Z_SOUTH_WALL, Z_SOUTH_BACK);
    const exits = r.doors.filter((d) => d.isExit).map((d) => ({ c: d.pos.x, w: dw }));
    walls.push(...hLineWithGaps(Z_SOUTH_BACK, r.rect.x0, r.rect.x1, exits));
  }
  // 북쪽 방·계단실 옆벽 + 뒷벽
  const northBoxes: Rect[] = [...northRooms.map((r) => r.rect), ...stairs];
  for (const b of northBoxes) {
    addV(b.x0, Z_NORTH_BACK, Z_NORTH_WALL);
    addV(b.x1, Z_NORTH_BACK, Z_NORTH_WALL);
    walls.push({ a: { x: b.x0, z: Z_NORTH_BACK }, b: { x: b.x1, z: Z_NORTH_BACK } });
  }

  for (const r of southRooms) hideSpots.push(...hideSpotsFor(r, true));
  for (const r of northRooms) hideSpots.push(...hideSpotsFor(r, false));

  return { id: fd.id, y: FLOOR_INDEX[fd.id] * WORLD.FLOOR_H, rooms, walls, stairs, hideSpots };
}

function makeRoom(def: RoomDef, floor: FloorId, rect: Rect): RoomLayout {
  return { id: def.id, name: def.name, type: def.type, floor, rect, doors: [] };
}

/** 층의 동쪽 끝 x (복도 길이). 일반 층은 WORLD.L, 부분 층은 더 짧다. */
export function floorExtent(fl: FloorLayout): number {
  let m = 0;
  for (const r of fl.rooms) m = Math.max(m, r.rect.x1);
  return m;
}

export function getFloor(layout: Layout, id: FloorId): FloorLayout {
  const f = layout.floors.find((x) => x.id === id);
  if (!f) throw new Error(`unknown floor ${id}`);
  return f;
}

export function getRoom(layout: Layout, roomId: string): RoomLayout | undefined {
  for (const f of layout.floors) { const r = f.rooms.find((x) => x.id === roomId); if (r) return r; }
  return undefined;
}

export function roomCenter(r: RoomLayout): Vec2 {
  return { x: (r.rect.x0 + r.rect.x1) / 2, z: (r.rect.z0 + r.rect.z1) / 2 };
}

// ───────────── 길찾기 그래프 ─────────────
//
// 노드 종류(층마다):
//  - 복도 노드: z=0, 간격 ≤ NAV_STEP
//  - 문 밖/문 안 노드: 문 중심선 위, 벽에서 NAV_OUT / NAV_IN 만큼. 방 중심 노드와 연결.
//  - 탈출구 문 안 노드: 외벽 안쪽.
//  - 계단 노드(계단실마다 3개): 복도 쪽 'out', 복도 벽에서 STAIR_NODE_S 안쪽 'S', 안쪽 벽에서 STAIR_NODE_N 앞 'N'.
//    S_f ↔ N_{f+1} 이 층간 경사로(위로 오르는 길). 같은 층 S↔N 은 계단참을 걸어 건너는 구간.

interface StairNodes { x: number; out: number; s: number; n: number }

function buildNav(floors: FloorLayout[]): NavNode[] {
  const nav: NavNode[] = [];
  const add = (floor: FloorId, pos: Vec2): number => { nav.push({ id: nav.length, floor, pos, links: [] }); return nav.length - 1; };
  const link = (a: number, b: number): void => {
    const na = nav[a]!, nb = nav[b]!;
    if (!na.links.includes(b)) na.links.push(b);
    if (!nb.links.includes(a)) nb.links.push(a);
  };
  const stairsByFloor = new Map<FloorId, StairNodes[]>();

  for (const fl of floors) {
    const ext = floorExtent(fl);
    const corridor: number[] = [];
    const n = Math.max(2, Math.ceil((ext - 3) / LAYOUT.NAV_STEP) + 1);
    const step = (ext - 3) / (n - 1);
    for (let i = 0; i < n; i++) corridor.push(add(fl.id, { x: 1.5 + i * step, z: 0 }));
    for (let i = 1; i < corridor.length; i++) link(corridor[i - 1]!, corridor[i]!);

    const nearestCorridor = (x: number): number[] =>
      [...corridor].sort((p, q) => Math.abs(nav[p]!.pos.x - x) - Math.abs(nav[q]!.pos.x - x)).slice(0, 2);

    for (const room of fl.rooms) {
      const center = add(fl.id, roomCenter(room));
      for (const d of room.doors) {
        if (d.isExit) {
          const inner = add(fl.id, { x: d.pos.x, z: d.pos.z - LAYOUT.NAV_IN });
          link(inner, center);
          continue;
        }
        const sign = d.pos.z > 0 ? 1 : -1;
        const out = add(fl.id, { x: d.pos.x, z: sign * (WORLD.CORRIDOR_HALF - LAYOUT.NAV_OUT) });
        const inn = add(fl.id, { x: d.pos.x, z: sign * (WORLD.CORRIDOR_HALF + LAYOUT.NAV_IN) });
        link(out, inn); link(inn, center);
        for (const c of nearestCorridor(d.pos.x)) link(out, c);
      }
    }

    const list: StairNodes[] = [];
    for (const s of fl.stairs) {
      const x = (s.x0 + s.x1) / 2;
      const out = add(fl.id, { x, z: Z_NORTH_WALL + LAYOUT.NAV_OUT });
      const sN = add(fl.id, { x, z: Z_NORTH_WALL - LAYOUT.STAIR_NODE_S });
      const nN = add(fl.id, { x, z: Z_NORTH_BACK + LAYOUT.STAIR_NODE_N });
      link(out, sN); link(sN, nN);
      for (const c of nearestCorridor(x)) link(out, c);
      list.push({ x, out, s: sN, n: nN });
    }
    stairsByFloor.set(fl.id, list);
  }

  // 층간 연결: 아래층 S ↔ 위층 N
  const byIndex = [...floors].sort((a, b) => FLOOR_INDEX[a.id] - FLOOR_INDEX[b.id]);
  for (let i = 0; i + 1 < byIndex.length; i++) {
    const lo = stairsByFloor.get(byIndex[i]!.id) ?? [], hi = stairsByFloor.get(byIndex[i + 1]!.id) ?? [];
    for (const a of lo) {
      const b = hi.find((h) => Math.abs(h.x - a.x) < 1e-6);
      if (b) link(a.s, b.n);
    }
  }
  return nav;
}

// ───────────── 생성 진입점 ─────────────

export function buildLayout(def: BuildingDef): Layout {
  const stairX = [...def.stairs.xRatio].sort((a, b) => a - b).map((r) => r * WORLD.L);
  const floors = def.floors.map((f) => buildFloor(f, stairX));
  return { floors, nav: buildNav(floors) };
}

// ───────────── 길찾기 (A*) ─────────────

export interface PathPoint { floor: FloorId; pos: Vec2 }

interface NavIndex { nodesByFloor: Map<FloorId, NavNode[]>; wallsByFloor: Map<FloorId, Segment[]>; yByFloor: Map<FloorId, number> }
const indexCache = new WeakMap<Layout, NavIndex>();

function indexOf(layout: Layout): NavIndex {
  let idx = indexCache.get(layout);
  if (!idx) {
    idx = { nodesByFloor: new Map(), wallsByFloor: new Map(), yByFloor: new Map() };
    for (const f of layout.floors) { idx.nodesByFloor.set(f.id, []); idx.wallsByFloor.set(f.id, f.walls); idx.yByFloor.set(f.id, f.y); }
    for (const n of layout.nav) idx.nodesByFloor.get(n.floor)!.push(n);
    indexCache.set(layout, idx);
  }
  return idx;
}

/** pos 에서 벽에 안 막히고 보이는 가장 가까운 노드. 없으면 그냥 가장 가까운 노드. */
export function nearestNode(layout: Layout, floor: FloorId, pos: Vec2): NavNode | null {
  const idx = indexOf(layout);
  const nodes = idx.nodesByFloor.get(floor) ?? [];
  const walls = idx.wallsByFloor.get(floor) ?? [];
  const d2 = (n: NavNode) => (n.pos.x - pos.x) ** 2 + (n.pos.z - pos.z) ** 2;
  const sorted = [...nodes].sort((a, b) => d2(a) - d2(b));
  for (const n of sorted) if (!segmentsBlock(walls, pos, n.pos)) return n;
  return sorted[0] ?? null;
}

class MinHeap {
  private a: { id: number; f: number }[] = [];
  get size(): number { return this.a.length; }
  push(id: number, f: number): void {
    const a = this.a; a.push({ id, f });
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (a[p]!.f <= a[i]!.f) break;
      [a[p], a[i]] = [a[i]!, a[p]!]; i = p;
    }
  }
  pop(): number {
    const a = this.a; const top = a[0]!; const last = a.pop()!;
    if (a.length > 0) {
      a[0] = last; let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1; let m = i;
        if (l < a.length && a[l]!.f < a[m]!.f) m = l;
        if (r < a.length && a[r]!.f < a[m]!.f) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i]!, a[m]!]; i = m;
      }
    }
    return top.id;
  }
}

/** 노드 id 사이 최단 경로(노드 id 배열). 못 가면 null. 층간은 3D 거리로 비용 계산. */
export function findNodePath(layout: Layout, fromId: number, toId: number): number[] | null {
  const idx = indexOf(layout);
  const nav = layout.nav;
  const start = nav[fromId], goal = nav[toId];
  if (!start || !goal) return null;
  const y = (n: NavNode) => idx.yByFloor.get(n.floor) ?? 0;
  const dist = (a: NavNode, b: NavNode) => Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z, y(a) - y(b));
  const g = new Map<number, number>([[fromId, 0]]);
  const prev = new Map<number, number>();
  const closed = new Set<number>();
  const open = new MinHeap();
  open.push(fromId, dist(start, goal));
  while (open.size > 0) {
    const cur = open.pop();
    if (cur === toId) {
      const path = [cur];
      while (prev.has(path[0]!)) path.unshift(prev.get(path[0]!)!);
      return path;
    }
    if (closed.has(cur)) continue;
    closed.add(cur);
    const cn = nav[cur]!;
    for (const nb of cn.links) {
      if (closed.has(nb)) continue;
      const nn = nav[nb]!;
      const ng = g.get(cur)! + dist(cn, nn);
      if (ng < (g.get(nb) ?? Infinity)) {
        g.set(nb, ng); prev.set(nb, cur);
        open.push(nb, ng + dist(nn, goal));
      }
    }
  }
  return null;
}

/** 임의의 두 지점 사이 경로. 시작·끝점을 포함한 지점 목록, 못 가면 null. */
export function findPath(layout: Layout, from: PathPoint, to: PathPoint): PathPoint[] | null {
  if (from.floor === to.floor) {
    const walls = indexOf(layout).wallsByFloor.get(from.floor) ?? [];
    if (!segmentsBlock(walls, from.pos, to.pos)) return [from, to];
  }
  const a = nearestNode(layout, from.floor, from.pos);
  const b = nearestNode(layout, to.floor, to.pos);
  if (!a || !b) return null;
  const ids = findNodePath(layout, a.id, b.id);
  if (!ids) return null;
  const pts: PathPoint[] = [from, ...ids.map((id) => ({ floor: layout.nav[id]!.floor, pos: layout.nav[id]!.pos })), to];
  return pts;
}

