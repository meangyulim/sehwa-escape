// 건물 생성기 — 클라이언트(메시)와 서버(시야·길찾기)가 공유하는 유일한 구현. ARCHITECTURE 3절.
// 순수 함수만 둔다(DOM·Node API 금지). data/building.json 을 읽는 일은 호출자가 한다.
import { LAYOUT, SEAT, WORLD } from './constants';
import { OBJ } from './interactables';
import type {
  BuildingDef, FloorDef, FloorId, FloorLayout, HideSpot, InteractableDef, InteractableKind, Layout, NavNode, ObjState,
  Rect, RoomDef, RoomLayout, Seat, Segment, Vec2,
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

/** c 가 a-b 의 축 정렬 상자 안에 있는가(공선 점이 선분 위인지 볼 때) */
function inBox(a: Vec2, b: Vec2, c: Vec2): boolean {
  return c.x >= Math.min(a.x, b.x) - EPS && c.x <= Math.max(a.x, b.x) + EPS
    && c.z >= Math.min(a.z, b.z) - EPS && c.z <= Math.max(a.z, b.z) + EPS;
}

/** 두 선분이 만나거나 닿으면 true. 끝점 접촉·공선 겹침도 만남으로 본다(T1-6b: 문짝과 벽이 맞닿는 문설주 꼭짓점 누수 방지). */
function segmentsTouch(p: Vec2, q: Vec2, r: Vec2, s: Vec2): boolean {
  const d1 = orient(r, s, p), d2 = orient(r, s, q), d3 = orient(p, q, r), d4 = orient(p, q, s);
  if (((d1 > EPS && d2 < -EPS) || (d1 < -EPS && d2 > EPS)) && ((d3 > EPS && d4 < -EPS) || (d3 < -EPS && d4 > EPS))) return true;
  return (Math.abs(d1) <= EPS && inBox(r, s, p)) || (Math.abs(d2) <= EPS && inBox(r, s, q))
    || (Math.abs(d3) <= EPS && inBox(p, q, r)) || (Math.abs(d4) <= EPS && inBox(p, q, s));
}

/** 선분 a→b 가 walls 중 하나라도 가로지르거나 닿으면 true(끝점 접촉 포함). 충돌·시야·길찾기 공용. */
export function segmentsBlock(walls: readonly Segment[], a: Vec2, b: Vec2): boolean {
  for (const w of walls) if (segmentsTouch(a, b, w.a, w.b)) return true;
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

/** 수직선(x 고정) z0..z1 에서 gaps(중심,폭)를 뺀 선분들 */
function vLineWithGaps(x: number, z0: number, z1: number, gaps: { c: number; w: number }[]): Segment[] {
  return hLineWithGaps(0, z0, z1, gaps).map((s) => ({ a: { x, z: s.a.x }, b: { x, z: s.b.x } }));
}

function vSeg(x: number, z0: number, z1: number): Segment { return { a: { x, z: z0 }, b: { x, z: z1 } }; }

/** 계단실 안 구역(T3-1c). 월드(client/src/world/stairs.ts)와 같은 치수: 복도 쪽 입구 구역 → 계단 구역(중앙 벽 x=cx 로 갈림) → 층참 구역.
 *  sg = 안쪽 방향(북쪽 계단 −1, 남쪽 계단 +1). zEntry = 입구|계단 경계, zLand = 계단|층참 경계. xUp = 올라가는 계단 쪽, xDown = 내려가는 계단 쪽 */
export interface StairGeom { cx: number; sg: 1 | -1; zEntry: number; zLand: number; xUp: number; xDown: number; zEntryNode: number; zFlightNode: number; zLandNode: number }
export function stairGeom(s: Rect): StairGeom {
  const sg = s.z0 > 0 ? 1 : -1;
  const front = sg < 0 ? s.z1 : s.z0, back = sg < 0 ? s.z0 : s.z1;
  const cx = (s.x0 + s.x1) / 2, q = (s.x1 - s.x0) / 4;
  const zEntry = front + sg * LAYOUT.STAIR_ENTRY_D;
  const zLand = zEntry + sg * LAYOUT.STAIR_STEPS * LAYOUT.STAIR_TREAD;
  return {
    cx, sg, zEntry, zLand, xUp: cx - q, xDown: cx + q,
    zEntryNode: front + sg * LAYOUT.STAIR_NODE_S, zFlightNode: (zEntry + zLand) / 2, zLandNode: back - sg * LAYOUT.STAIR_NODE_N,
  };
}

// ───────────── 층 생성 ─────────────

type Interval = { l: number; r: number };

/** 북쪽 방을 중심 위치에 놓되, 서로·계단실과 겹치면 동쪽으로 밀고, 동쪽 끝을 넘치면 서쪽으로 되민다. */
function placeNorth(widths: number[], desired: number[], obstacles: Interval[], minX: number, extent: number): Interval[] {
  const n = widths.length;
  const res: Interval[] = [];
  let prevR = minX;
  for (let i = 0; i < n; i++) {
    const w = widths[i] ?? 0;
    let l = Math.max((desired[i] ?? 0) - w / 2, prevR, minX);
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

/** 은신처 정원 기본값(GDD 4절 Q-8). BuildingDef.hideCapacity 에 없는 종류는 이 값 */
export const HIDE_CAPACITY_DEFAULT = 1;

function hideSpotsFor(room: RoomLayout, south: boolean, caps: BuildingDef['hideCapacity']): HideSpot[] {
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
  const capacity = caps?.[room.type] ?? HIDE_CAPACITY_DEFAULT;
  return pts.map((pos, i) => ({ id: `${room.id}-h${i + 1}`, roomId: room.id, pos, capacity }));
}

interface StairPlan { idx: number; x: number; south: boolean; host?: string; floors?: FloorId[] }   // idx = stairs.xRatio 의 index

/** 이 층에 있는 계단. 부분 층(6F)은 그중 가장 서쪽 1개만 연결 */
function connectedStairs(fd: FloorDef, all: StairPlan[]): StairPlan[] {
  const here = all.filter((p) => !p.floors || p.floors.includes(fd.id));
  return fd.partial ? here.slice(0, 1) : here;
}

interface SouthSlot { def: RoomDef; x0: number; x1: number; annex: boolean; inside?: boolean }

/** list 를 [from,to] 에 채우되 gaps(남쪽 줄 계단 칸)는 비워 둔다. 계단 양쪽 방 묶음은 누적 w 비율이 가장 가까운 지점에서 나눈다. */
function fillWithGaps(list: RoomDef[], from: number, to: number, gaps: Interval[], put: (d: RoomDef, x0: number, x1: number) => void): void {
  const sum = list.reduce((s, r) => s + (r.w ?? 1), 0);
  const g = gaps[0];
  if (list.length === 0) return;
  if (!g) {
    let cur = from;
    list.forEach((def, i) => {
      const x0 = cur;
      cur += ((def.w ?? 1) * (to - from)) / (sum || 1);
      put(def, x0, i === list.length - 1 ? to : cur);
    });
    return;
  }
  const gapsW = gaps.reduce((s, q) => s + (q.r - q.l), 0);
  const target = (g.l - from) / Math.max(EPS, to - from - gapsW);
  let best = 0, bestErr = Infinity, acc = 0;
  for (let k = 0; k <= list.length; k++) {
    if (k > 0) acc += list[k - 1]!.w ?? 1;
    const err = Math.abs(acc / sum - target);
    const westOk = k > 0 || g.l - from < 1, eastOk = k < list.length || to - g.r < 1;
    if (westOk && eastOk && err < bestErr) { best = k; bestErr = err; }
  }
  fillWithGaps(list.slice(0, best), from, g.l, [], put);
  fillWithGaps(list.slice(best), g.r, to, gaps.slice(1), put);
}

interface ElevSlot { def: RoomDef; l: number; r: number }

/** 남쪽 줄 배치: 별동 방은 [0, annexW]를, 본관 방은 [annexW, extent]를 w 비율로 채운다. 남쪽 계단·엘리베이터 칸은 비워 두고, 엘리베이터는 그 칸에 방으로 넣는다. */
function placeSouth(fd: FloorDef, annexW: number, extent: number, plans: StairPlan[] = [], elev: ElevSlot | null = null): SouthSlot[] {
  const ann = fd.south.filter((d) => d.zone === 'annex' || d.zone === 'end');
  const main = fd.south.filter((d) => d.zone !== 'annex' && d.zone !== 'end');
  const out: SouthSlot[] = [];
  fillWithGaps(ann, 0, annexW, [], (def, x0, x1) => out.push({ def, x0, x1, annex: true }));
  const gaps: Interval[] = plans.filter((p) => p.south && !fd.south.some((d) => d.id === p.host))
    .map((p) => ({ l: p.x - LAYOUT.STAIR_W / 2, r: p.x + LAYOUT.STAIR_W / 2 }));
  if (elev) gaps.push({ l: elev.l, r: elev.r });
  gaps.sort((p, q) => p.l - q.l);
  fillWithGaps(main, ann.length > 0 ? annexW : 0, extent, gaps, (def, x0, x1) => out.push({ def, x0, x1, annex: false }));
  if (elev) { out.push({ def: elev.def, x0: elev.l, x1: elev.r, annex: false }); out.sort((p, q) => p.x0 - q.x0); }
  for (const p of plans) {   // 현관 안 계단: 방 칸의 동쪽 끝에 붙이고, 방(홀)은 그만큼 줄인다
    const slot = out.find((q) => q.def.id === p.host);
    if (slot) { slot.x1 = p.x - LAYOUT.STAIR_W / 2; slot.inside = true; }
  }
  return out;
}

/** 서쪽 끝 방(zone annex/end)이 차지하는 폭. annex=데이터 지정 폭, end=일반 층과 같은 w 단위 길이. 없으면 0. */
function annexWidth(def: BuildingDef, fd: FloorDef): number {
  const west = fd.south.filter((d) => d.zone === 'annex' || d.zone === 'end');
  if (west.length === 0) return 0;
  if (west.some((d) => d.zone === 'annex')) return def.annex?.widthM ?? 0;
  const sw = west.reduce((q, r) => q + (r.w ?? 1), 0);
  const all = fd.south.reduce((q, r) => q + (r.w ?? 1), 0) || 1;
  return sw * (fd.partial ? LAYOUT.ROOM_UNIT_W : WORLD.L / all);
}

/** 엘리베이터 칸 중심 x: anchor 층 남쪽 줄(엘리베이터 없이 배치)에서 after 방의 동쪽 끝. 데이터에 없으면 null */
function elevatorX(def: BuildingDef): number | null {
  const e = def.elevator;
  if (!e) return null;
  const fd = def.floors.find((f) => f.id === e.anchor.floor);
  const slot = fd && placeSouth(fd, annexWidth(def, fd), WORLD.L).find((q) => q.def.id === e.anchor.after);
  if (!slot) throw new Error(`elevator anchor ${e.anchor.floor}/${e.anchor.after} not found`);
  return slot.x1;
}

/** 이 층의 엘리베이터 칸. 부분 층이거나 칸이 본관 남쪽 줄 [annexW, L] 밖이면 없음 */
function elevatorSlot(def: BuildingDef, fd: FloorDef, ex: number | null): ElevSlot | null {
  if (ex === null || !def.elevator || fd.partial) return null;
  const half = def.elevator.widthM / 2;
  if (ex - half < annexWidth(def, fd) + EPS || ex + half > WORLD.L - EPS) return null;
  return { def: { id: `${fd.id.toLowerCase()}-elev`, name: '엘리베이터', type: 'elevator' }, l: ex - half, r: ex + half };
}

/** 반층 방(P-10): 계단실 뒷벽(z=Z_NORTH_BACK) 북쪽, 계단 중심 x(+dxM) 기준 폭 widthM·깊이 depthM. 문은 남벽의 계단참 구간에 고르게 */
function mezzanineRooms(fd: FloorDef, plans: StairPlan[], stairs: Rect[]): RoomLayout[] {
  return (fd.mezzanines ?? []).map((m) => {
    const j = plans.findIndex((p) => p.idx === m.stairIndex);
    const st = stairs[j];
    if (!st || plans[j]!.south) throw new Error(`mezzanine ${m.id}: stair ${m.stairIndex} is not a north stair on ${fd.id}`);
    const x0 = Math.max(0, (st.x0 + st.x1) / 2 + (m.dxM ?? 0) - m.widthM / 2);
    const r = makeRoom(m, fd.id, { x0, x1: x0 + m.widthM, z0: Z_NORTH_BACK - m.depthM, z1: Z_NORTH_BACK });
    r.dy = LAYOUT.MEZZ_DY;
    const n = Math.max(1, m.doors ?? 2);
    for (let i = 0; i < n; i++) r.doors.push({ roomId: r.id, pos: { x: st.x0 + ((st.x1 - st.x0) * (i + 0.5)) / n, z: Z_NORTH_BACK }, isExit: false });
    return r;
  });
}

/** 겹칠 수 있는 구간들을 합쳐 hLineWithGaps 의 gaps 로 */
function mergedGaps(ivs: Interval[]): { c: number; w: number }[] {
  const out: Interval[] = [];
  for (const iv of [...ivs].sort((p, q) => p.l - q.l)) {
    const last = out[out.length - 1];
    if (last && iv.l <= last.r + EPS) last.r = Math.max(last.r, iv.r); else out.push({ ...iv });
  }
  return out.map((q) => ({ c: (q.l + q.r) / 2, w: q.r - q.l }));
}

function buildFloor(def: BuildingDef, fd: FloorDef, allStairs: StairPlan[], ex: number | null): FloorLayout {
  const A = annexWidth(def, fd);
  const plans = connectedStairs(fd, allStairs);
  // 북쪽 계단은 z0=-7.5..z1=-1.5 (입구는 z1 쪽), 남쪽 계단은 z0=1.5..z1=9 (입구는 z0 쪽)
  const stairs: Rect[] = plans.map((p) => ({
    x0: p.x - LAYOUT.STAIR_W / 2, x1: p.x + LAYOUT.STAIR_W / 2,
    z0: p.south ? Z_SOUTH_WALL : Z_NORTH_BACK, z1: p.south ? Z_SOUTH_BACK : Z_NORTH_WALL,
  }));
  const northStairs = stairs.filter((r) => r.z1 < 0), southStairs = stairs.filter((r) => r.z0 > 0);
  let ext = fd.partial && stairs.length > 0
    ? Math.max(A, ...stairs.map((s) => s.x1)) + LAYOUT.PARTIAL_MARGIN
    : WORLD.L;

  const rooms: RoomLayout[] = [];
  const walls: Segment[] = [];
  const hideSpots: HideSpot[] = [];
  const dw = WORLD.DOOR_W;

  // --- 남쪽(별동 + 본관) ---
  const slots = placeSouth(fd, A, ext, plans, elevatorSlot(def, fd, ex));
  const annexSlots = slots.filter((s) => s.annex);
  const annexRooms: RoomLayout[] = annexSlots.map((s, i) => {
    const band = i === annexSlots.length - 1;   // 가장 동쪽 별동 방은 복도 폭까지 차지
    const r = makeRoom(s.def, fd.id, { x0: s.x0, x1: s.x1, z0: band ? Z_NORTH_WALL : Z_SOUTH_WALL, z1: Z_SOUTH_BACK });
    if (s.def.zone === 'annex') r.annex = true; else r.deadEnd = true;
    return r;
  });
  const insideHalls = new Set(slots.filter((q) => q.inside).map((q) => q.def.id));
  const SIDE_DOOR_Z = (Z_SOUTH_WALL + Z_SOUTH_BACK) / 2;
  const mainRooms: RoomLayout[] = slots.filter((s) => !s.annex)
    .map((s) => makeRoom(s.def, fd.id, { x0: s.x0, x1: s.x1, z0: Z_SOUTH_WALL, z1: Z_SOUTH_BACK }));

  // --- 북쪽(본관): 중심 비율 + 계단실 회피 ---
  const sortedNorth = [...fd.north].sort((p, q) => (p.x ?? 0) - (q.x ?? 0));
  const widths = sortedNorth.map((d) => (d.type === 'wc' ? LAYOUT.WC_W : LAYOUT.NORTH_ROOM_W));
  const desired = sortedNorth.map((d) => A + (d.x ?? 0) * (ext - A));
  const placed = placeNorth(widths, desired, northStairs.map((s) => ({ l: s.x0, r: s.x1 })), A, fd.partial ? Infinity : ext);
  if (fd.partial) for (const iv of placed) ext = Math.max(ext, iv.r);
  const northRooms = sortedNorth.map((d, i) => {
    const iv = placed[i]!;
    return makeRoom(d, fd.id, { x0: iv.l, x1: iv.r, z0: Z_NORTH_BACK, z1: Z_NORTH_WALL });
  });

  // --- 문 ---
  annexRooms.forEach((r, i) => {
    const last = i === annexRooms.length - 1;
    const next = annexRooms[i + 1];
    if (next) {   // 이웃 방과 사이 문 (겹치는 z 구간 중앙)
      const z = (Z_SOUTH_WALL + Z_SOUTH_BACK) / 2;
      r.doors.push({ roomId: r.id, pos: { x: r.rect.x1, z }, isExit: false });
      next.doors.push({ roomId: next.id, pos: { x: r.rect.x1, z }, isExit: false });
    }
    if (last) r.doors.push({ roomId: r.id, pos: { x: A, z: 0 }, isExit: false });   // 본관 복도 서쪽 끝
    if (r.type === 'exit') r.doors.push({ roomId: r.id, pos: { x: (r.rect.x0 + r.rect.x1) / 2, z: Z_SOUTH_BACK }, isExit: true });
  });
  for (const r of mainRooms) {
    const w = r.rect.x1 - r.rect.x0;
    const fracs = w < LAYOUT.SMALL_ROOM_W ? [0.5] : LAYOUT.DOOR_FRAC;
    for (const f of fracs) r.doors.push({ roomId: r.id, pos: { x: r.rect.x0 + w * f, z: Z_SOUTH_WALL }, isExit: false });
    if (r.type === 'exit') r.doors.push({ roomId: r.id, pos: { x: r.rect.x0 + w / 2, z: Z_SOUTH_BACK }, isExit: true });
    if (insideHalls.has(r.id)) r.doors.push({ roomId: r.id, pos: { x: r.rect.x1, z: SIDE_DOOR_Z }, isExit: false });   // 홀 → 계단
  }
  for (const r of northRooms) {
    r.doors.push({ roomId: r.id, pos: { x: (r.rect.x0 + r.rect.x1) / 2, z: Z_NORTH_WALL }, isExit: false });
  }
  const southRooms = [...annexRooms, ...mainRooms];
  const mezzRooms = mezzanineRooms(fd, plans, stairs);
  rooms.push(...southRooms, ...northRooms, ...mezzRooms);

  // --- 벽 ---
  const stairC = northStairs.map((s) => (s.x0 + s.x1) / 2);
  const openGap = (c: number) => ({ c, w: LAYOUT.STAIR_OPEN_W });
  // 본관 복도 남·북 벽 (문·계단 개구부 제외)
  walls.push(...hLineWithGaps(Z_SOUTH_WALL, A, ext,
    [...mainRooms.filter((r) => r.type !== 'elevator')   // 엘리베이터 문은 늘 닫혀 있다(Q-2): 벽을 막아 둔다
      .flatMap((r) => r.doors.filter((d) => d.pos.z === Z_SOUTH_WALL).map((d) => ({ c: d.pos.x, w: dw }))),
      ...southStairs.map((s) => openGap((s.x0 + s.x1) / 2))]));
  walls.push(...hLineWithGaps(Z_NORTH_WALL, A, ext, [
    ...northRooms.map((r) => ({ c: r.doors[0]!.pos.x, w: dw })),
    ...stairC.filter((c) => c >= A).map(openGap),
  ]));
  walls.push(vSeg(ext, Z_NORTH_WALL, Z_SOUTH_WALL));
  if (A === 0) walls.push(vSeg(0, Z_NORTH_WALL, Z_SOUTH_WALL));

  const seen = new Set<string>();
  const addV = (x: number, z0: number, z1: number) => {
    const key = `${x.toFixed(4)}|${z0}|${z1}`;
    if (!seen.has(key)) { seen.add(key); walls.push(vSeg(x, z0, z1)); }
  };
  const atA = (x: number) => A > 0 && Math.abs(x - A) < EPS;   // x=A 경계는 별동 쪽 벽이 담당

  // 본관 남쪽 방: 사이 벽 + 외벽(탈출구 제외)
  for (const r of mainRooms) {
    if (!atA(r.rect.x0) && !southStairs.some((s) => Math.abs(s.x1 - r.rect.x0) < EPS)) addV(r.rect.x0, Z_SOUTH_WALL, Z_SOUTH_BACK);
    if (!southStairs.some((s) => Math.abs(s.x0 - r.rect.x1) < EPS)) addV(r.rect.x1, Z_SOUTH_WALL, Z_SOUTH_BACK);
    const exits = r.doors.filter((d) => d.isExit).map((d) => ({ c: d.pos.x, w: dw }));
    walls.push(...hLineWithGaps(Z_SOUTH_BACK, r.rect.x0, r.rect.x1, exits));
  }
  // 남쪽 계단: 옆벽(홀과 맞닿으면 문 구간 제외) + 외벽
  for (const s of southStairs) {
    const hall = mainRooms.find((r) => Math.abs(r.rect.x1 - s.x0) < EPS && insideHalls.has(r.id));
    walls.push(...vLineWithGaps(s.x0, Z_SOUTH_WALL, Z_SOUTH_BACK, hall ? [{ c: SIDE_DOOR_Z, w: dw }] : []));
    addV(s.x1, Z_SOUTH_WALL, Z_SOUTH_BACK);
    walls.push({ a: { x: s.x0, z: Z_SOUTH_BACK }, b: { x: s.x1, z: Z_SOUTH_BACK } });
  }
  // 별동 방: 북변(계단 개구부), 외벽(탈출구), 서변, 그리고 가장 동쪽 방의 동변(복도로 가는 문)
  annexRooms.forEach((r, i) => {
    const { x0, x1, z0 } = r.rect;
    walls.push(...hLineWithGaps(z0, x0, x1, stairC.filter((c) => c > x0 && c < x1).map(openGap)));
    walls.push(...hLineWithGaps(Z_SOUTH_BACK, x0, x1, r.doors.filter((d) => d.isExit).map((d) => ({ c: d.pos.x, w: dw }))));
    const vGaps = (x: number) => r.doors.filter((d) => !d.isExit && Math.abs(d.pos.x - x) < EPS).map((d) => ({ c: d.pos.z, w: dw }));
    walls.push(...vLineWithGaps(x0, z0, Z_SOUTH_BACK, vGaps(x0)));
    if (i === annexRooms.length - 1) walls.push(...vLineWithGaps(x1, z0, Z_SOUTH_BACK, vGaps(x1)));
  });
  // 북쪽 방·계단실 옆벽 + 뒷벽(반층 방 문이 난 계단실 뒷벽은 그 문 자리를 뺀다)
  const northBoxes: Rect[] = [...northRooms.map((r) => r.rect), ...northStairs];
  const mezzDoors = mezzRooms.flatMap((r) => r.doors);
  for (const b of northBoxes) {
    addV(b.x0, Z_NORTH_BACK, Z_NORTH_WALL);
    addV(b.x1, Z_NORTH_BACK, Z_NORTH_WALL);
    walls.push(...hLineWithGaps(Z_NORTH_BACK, b.x0, b.x1, mezzDoors.filter((d) => d.pos.x > b.x0 && d.pos.x < b.x1).map((d) => ({ c: d.pos.x, w: dw }))));
  }
  // 반층 방: 남벽은 북쪽 방·계단실 뒷벽이 이미 있는 구간을 빼고, 나머지 세 벽
  for (const r of mezzRooms) {
    const { x0, x1, z0, z1 } = r.rect;
    walls.push(...hLineWithGaps(z1, x0, x1, mergedGaps(northBoxes.map((b) => ({ l: b.x0, r: b.x1 })))));
    walls.push({ a: { x: x0, z: z0 }, b: { x: x1, z: z0 } });
    addV(x0, z0, z1); addV(x1, z0, z1);
  }
  // 계단실 중앙 벽(T3-1c): 올라가는 계단과 내려가는 계단 사이, 계단 구역 전체. 구덩이 바닥부터 천장까지라 충돌·시야 모두 막는다.
  //  난간은 중앙 벽·옆벽에 붙어 있어 따로 선분이 없다.
  for (const s of stairs) { const g = stairGeom(s); walls.push(vSeg(g.cx, Math.min(g.zEntry, g.zLand), Math.max(g.zEntry, g.zLand))); }

  for (const r of southRooms) hideSpots.push(...hideSpotsFor(r, true, def.hideCapacity));
  for (const r of northRooms) hideSpots.push(...hideSpotsFor(r, false, def.hideCapacity));

  const objects = placeObjects(rooms, hideSpots);
  // 서쪽 끝 잠긴 연결문(세화고 쪽): 복도 서쪽 끝 벽, 서쪽 끝이 방이면 그 방의 서쪽 벽. 벽은 막힌 채로 둔다
  if (def.westLink?.floors.includes(fd.id)) {
    const west = A > 0 ? southRooms.find((r) => Math.abs(r.rect.x0) < EPS) : undefined;
    const z = west ? clamp(0, west.rect.z0 + dw, west.rect.z1 - dw) : 0;
    objects.push({ id: `${fd.id.toLowerCase()}-westlink`, kind: 'door', roomId: west ? west.id : 'corridor', pos: { x: 0, z }, dir: { x: 1, z: 0 }, state: 'locked' });
  }
  return { id: fd.id, y: FLOOR_INDEX[fd.id] * WORLD.FLOOR_H, rooms, walls, stairs, hideSpots, objects };
}

// ───────────── 교실 좌석 · 사물 자동 배치 (T1-1a, GDD 4-1) ─────────────

/** 교실 좌석(GDD 0절: 4열×6행, 열 사이 통로 SEAT.AISLE). 앞(칠판)=rect.x0. 방이 짧으면 행 수를 줄인다.
 *  월드(책상·의자 메시)와 서버(의자 사물)가 같은 결과를 쓴다. */
export function classroomSeats(rect: Rect): Seat[] {
  const { COLS, ROWS, DESK_W, DESK_D, CHAIR_OFF, CHAIR_BACK, AISLE, FRONT, BACK, MIN_ROW_GAP } = SEAT;
  const side = (rect.z1 - rect.z0 - COLS * DESK_W - (COLS - 1) * AISLE) / 2;   // 창가·복도 벽 쪽 여유
  const unit = DESK_D / 2 + CHAIR_OFF + CHAIR_BACK;                             // 책상 앞 모서리 → 의자 등받이 끝
  const avail = rect.x1 - rect.x0 - FRONT - BACK;
  if (side < 0 || avail < unit) return [];
  const rows = Math.min(ROWS, Math.floor((avail - unit) / (unit + MIN_ROW_GAP) + EPS) + 1);
  const pitch = rows > 1 ? (avail - unit) / (rows - 1) : 0;
  const out: Seat[] = [];
  for (let row = 0; row < rows; row++) for (let col = 0; col < COLS; col++) {
    const x = rect.x0 + FRONT + DESK_D / 2 + row * pitch;
    const z = rect.z0 + side + DESK_W / 2 + col * (DESK_W + AISLE);
    out.push({ row, col, desk: { x, z }, chair: { x: x + CHAIR_OFF, z } });
  }
  return out;
}

const NO_LIGHT = new Set(['exit', 'locked', 'elevator']);
const BLIND_ROOMS = new Set(['classroom', 'lab', 'music', 'art', 'computer', 'edutech', 'office', 'library', 'study']);
const FAUCET_ROOMS = new Set(['wc', 'lab']);

/** 문이 놓인 벽에서 방 안쪽을 향하는 단위 벡터 */
function inwardOf(r: RoomLayout, p: Vec2): Vec2 {
  if (Math.abs(p.z - r.rect.z0) < EPS) return { x: 0, z: 1 };
  if (Math.abs(p.z - r.rect.z1) < EPS) return { x: 0, z: -1 };
  if (Math.abs(p.x - r.rect.x0) < EPS) return { x: 1, z: 0 };
  return { x: -1, z: 0 };
}

/** 방의 복도 쪽 벽(남쪽 줄 z0=+1.5, 북쪽 줄 z1=-1.5). 복도가 없는 방(별동·막다른 방)은 null */
function corridorWall(r: RoomLayout): { z: number; dir: Vec2 } | null {
  if (!r.annex && !r.deadEnd && Math.abs(r.rect.z0 - Z_SOUTH_WALL) < EPS) return { z: Z_SOUTH_WALL, dir: { x: 0, z: 1 } };
  if (Math.abs(r.rect.z1 - Z_NORTH_WALL) < EPS && r.rect.z0 < Z_NORTH_WALL) return { z: Z_NORTH_WALL, dir: { x: 0, z: -1 } };
  return null;
}

/** 복도 쪽 벽 위에서 문들과 가장 먼 x (후보: 폭의 0.5·0.3·0.7 지점) */
function wallSpotAwayFromDoors(r: RoomLayout, wallZ: number): number {
  const doorsX = r.doors.filter((d) => Math.abs(d.pos.z - wallZ) < EPS).map((d) => d.pos.x);
  const w = r.rect.x1 - r.rect.x0;
  let best = r.rect.x0 + w / 2, bestD = -1;
  for (const f of [0.5, 0.3, 0.7]) {
    const x = r.rect.x0 + w * f;
    const d = Math.min(Infinity, ...doorsX.map((q) => Math.abs(q - x)));
    if (d > bestD + EPS) { best = x; bestD = d; }
  }
  return best;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

function placeObjects(rooms: RoomLayout[], hideSpots: HideSpot[]): InteractableDef[] {
  const out: InteractableDef[] = [];
  const put = (id: string, kind: InteractableKind, roomId: string, pos: Vec2, dir: Vec2, state?: ObjState) =>
    out.push({ id, kind, roomId, pos, dir, state: state ?? OBJ[kind].initial });
  const seenDoor = new Set<string>();
  const IN = LAYOUT.OBJ_INSET;

  for (const r of rooms) {
    const { x0, x1, z0, z1 } = r.rect;
    const inside = (p: Vec2, m = 0.1): Vec2 => ({ x: clamp(p.x, x0 + m, x1 - m), z: clamp(p.z, z0 + m, z1 - m) });
    const cw = corridorWall(r);
    const doors = r.doors.filter((d) => !d.isExit);

    // 문: 출입구 홀(exit)의 복도 쪽은 트인 공간이라 문을 두지 않는다. 이웃 방과 같이 쓰는 문은 한 번만
    if (r.type !== 'exit' && r.type !== 'elevator') doors.forEach((d, i) => {
      const key = `${d.pos.x.toFixed(3)}|${d.pos.z.toFixed(3)}`;
      if (seenDoor.has(key)) return;
      seenDoor.add(key);
      put(`${r.id}-door${i + 1}`, 'door', r.id, d.pos, inwardOf(r, d.pos), r.type === 'locked' ? 'locked' : undefined);
    });
    // 전등 스위치: 첫 문 옆 벽, 방 가운데 쪽으로 SWITCH_OFF
    const d0 = doors[0];
    if (d0 && !NO_LIGHT.has(r.type)) {
      const n = inwardOf(r, d0.pos);
      const c = roomCenter(r);
      const along = n.z !== 0 ? { x: Math.sign(c.x - d0.pos.x) || 1, z: 0 } : { x: 0, z: Math.sign(c.z - d0.pos.z) || 1 };
      const p = { x: d0.pos.x + along.x * LAYOUT.SWITCH_OFF + n.x * IN, z: d0.pos.z + along.z * LAYOUT.SWITCH_OFF + n.z * IN };
      put(`${r.id}-light`, 'lightSwitch', r.id, inside(p), n);
    }
    // 블라인드: 복도 쪽 창(문에서 가장 먼 지점)
    if (cw && BLIND_ROOMS.has(r.type)) {
      put(`${r.id}-blind`, 'blind', r.id, { x: wallSpotAwayFromDoors(r, cw.z), z: cw.z + cw.dir.z * IN }, cw.dir);
    }
    // 수도꼭지: 북쪽 줄 화장실은 세면대(서쪽 벽, 가운데 볼) 앞. 그 밖(실험실 등)은 첫 문이 있는 벽에서 문과 먼 쪽
    if (r.type === 'wc' && cw && cw.dir.z < 0) {
      put(`${r.id}-faucet`, 'faucet', r.id, inside({ x: x0 + LAYOUT.WC_SINK_DX, z: cw.z - LAYOUT.WC_SINK_DZ }), { x: 1, z: 0 });
    } else if (d0 && FAUCET_ROOMS.has(r.type)) {
      const n = inwardOf(r, d0.pos);
      const x = n.z !== 0 ? wallSpotAwayFromDoors(r, d0.pos.z) : d0.pos.x;
      put(`${r.id}-faucet`, 'faucet', r.id, inside({ x: x + n.x * 0.5, z: d0.pos.z + n.z * 0.5 }), n);
    }
    // 교실: 전자칠판·분필(앞벽 x0), 의자(좌석)
    if (r.type === 'classroom') {
      const cz = (z0 + z1) / 2, front = { x: 1, z: 0 };
      put(`${r.id}-board`, 'smartBoard', r.id, inside({ x: x0 + IN, z: cz + LAYOUT.SMARTBOARD_DZ }), front);
      put(`${r.id}-chalk`, 'chalk', r.id, { x: x0 + IN + 0.05, z: cz + LAYOUT.CHALK_DZ }, front);
      classroomSeats(r.rect).forEach((s, i) => put(`${r.id}-chair${i + 1}`, 'chair', r.id, s.chair, { x: -1, z: 0 }));
    }
    // 매점: 간식 SNACK_COUNT개, 안쪽 벽을 따라
    if (r.type === 'store') {
      const back = cw ? (cw.dir.z > 0 ? z1 : z0) : z1;
      const dirZ = back === z1 ? -1 : 1;
      for (let i = 0; i < LAYOUT.SNACK_COUNT; i++) {
        put(`${r.id}-snack${i + 1}`, 'snack', r.id, inside({ x: x0 + 1 + i * 0.6, z: back + dirZ * 0.6 }), { x: 0, z: dirZ });
      }
    }
    // 엘리베이터: 호출 버튼은 복도 쪽, 문 옆
    if (r.type === 'elevator' && d0) {
      const n = inwardOf(r, d0.pos);
      const out2 = { x: -n.x, z: -n.z };
      const p = { x: d0.pos.x + (n.z !== 0 ? LAYOUT.SWITCH_OFF : 0) + out2.x * IN, z: d0.pos.z + (n.x !== 0 ? LAYOUT.SWITCH_OFF : 0) + out2.z * IN };
      put(`${r.id}-call`, 'elevatorCall', r.id, p, out2);
    }
  }
  // 은신처: hideSpots 와 같은 id
  for (const h of hideSpots) {
    const r = rooms.find((q) => q.id === h.roomId)!;
    const c = roomCenter(r);
    const len = Math.hypot(c.x - h.pos.x, c.z - h.pos.z);
    put(h.id, 'hideSpot', h.roomId, h.pos, len < 1e-6 ? { x: 1, z: 0 } : { x: (c.x - h.pos.x) / len, z: (c.z - h.pos.z) / len });   // 방 가운데 쪽
  }
  return out;
}

function makeRoom(def: Pick<RoomDef, 'id' | 'name' | 'type'>, floor: FloorId, rect: Rect): RoomLayout {
  return { id: def.id, name: def.name, type: def.type, floor, rect, doors: [] };
}

/** 층의 동쪽 끝 x (복도 길이). 일반 층은 WORLD.L, 부분 층은 더 짧다. */
export function floorExtent(fl: FloorLayout): number {
  let m = 0;
  for (const w of fl.walls) m = Math.max(m, w.a.x, w.b.x);
  return m;
}

/** 서쪽 끝 방(1층 별동 / 막다른 방)과 복도의 경계 x. 해당 방이 없는 층은 0. */
export function annexEdge(fl: FloorLayout): number {
  let m = 0;
  for (const r of fl.rooms) if (r.annex || r.deadEnd) m = Math.max(m, r.rect.x1);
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

/** 대기석 월드 좌표(T3-4): BuildingDef.holdSeats 의 u·v 비율을 holdRoomId 방 rect 에 얹는다. 대기 방이 없으면 [] */
export function holdSeats(layout: Layout, def: BuildingDef): Vec2[] {
  const r = getRoom(layout, def.holdRoomId);
  if (!r) return [];
  const { x0, x1, z0, z1 } = r.rect;
  return (def.holdSeats ?? []).map(({ u, v }) => ({ x: x0 + u * (x1 - x0), z: z0 + v * (z1 - z0) }));
}

/** 이 층 은신처 spotId 의 정원. 모르는 id 는 0(숨을 수 없음) */
export function hideCapacity(floor: FloorLayout, spotId: string): number {
  return floor.hideSpots.find((h) => h.id === spotId)?.capacity ?? 0;
}

// ───────────── 길찾기 그래프 ─────────────
//
// 노드 종류(층마다):
//  - 복도 노드: 본관 복도(x ≥ 별동 경계)의 z=0, 간격 ≤ NAV_STEP
//  - 문 밖/문 안 노드: 문 중심선 위, 벽에서 NAV_OUT / NAV_IN 만큼. 방 중심 노드와 연결.
//    별동 방 사이 문은 양쪽 문 안 노드끼리 연결, 별동→복도 문은 문 밖 노드가 복도 노드와 연결.
//  - 탈출구 문 안 노드: 외벽 안쪽.
//  - 계단 노드(T3-1c, stairGeom): 층마다 'out'(복도 쪽, 별동 계단은 별동 방 안)·'S'(입구 구역 가운데).
//    두 층 f·f+1 에 같은 계단이 있으면 U(f 소속, 올라가는 계단 가운데)·L(층참)·D(f+1 소속, f+1 의 내려가는 계단 가운데)를 더해
//    S_f ↔ U ↔ L ↔ D ↔ S_{f+1}. 중앙 벽을 피해 U 는 xUp, D 는 xDown 쪽이다.
//    L 의 주인: 반층 방이 붙은 층참은 아래층 f(T3-0), 그 밖은 위층 f+1 — 월드 stairLink 와 같은 자리에서 층이 바뀐다.
//    반층 방 문 밖 노드(계단실 안)는 L 에, 문 안 노드는 방 중심에. 반층 방 노드는 모두 아래층 floor 다.
//  - 엘리베이터 방은 들어갈 수 없어 노드가 없다.

interface StairNodes { g: StairGeom; s: number; mezz: number[] }   // mezz = 이 계단 층참에 붙은 반층 방 문 밖 노드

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
    const A = annexEdge(fl);
    const corridor: number[] = [];
    const len = Math.max(0, ext - A - 3);
    const n = Math.max(2, Math.ceil(len / LAYOUT.NAV_STEP) + 1);
    for (let i = 0; i < n; i++) corridor.push(add(fl.id, { x: A + 1.5 + (i * len) / (n - 1), z: 0 }));
    for (let i = 1; i < corridor.length; i++) link(corridor[i - 1]!, corridor[i]!);

    const nearestCorridor = (x: number): number[] =>
      [...corridor].sort((p, q) => Math.abs(nav[p]!.pos.x - x) - Math.abs(nav[q]!.pos.x - x)).slice(0, 2);

    const centerOf = new Map<string, number>();
    const sideDoors = new Map<string, { inn: number; dirX: number; pos: Vec2 }[]>();   // 세로벽 문(별동)
    const mezzOuts: { node: number; x: number }[] = [];                                // 반층 방 문 밖(계단실 안)
    for (const room of fl.rooms) {
      if (room.type === 'elevator') continue;
      const rc = roomCenter(room);
      const center = add(fl.id, rc);
      centerOf.set(room.id, center);
      for (const d of room.doors) {
        if (room.dy !== undefined) {   // 반층 방: 남벽 문, 방은 북쪽
          const inn = add(fl.id, { x: d.pos.x, z: d.pos.z - LAYOUT.NAV_IN });
          const out = add(fl.id, { x: d.pos.x, z: d.pos.z + LAYOUT.NAV_OUT });
          link(out, inn); link(inn, center);
          mezzOuts.push({ node: out, x: d.pos.x });
        } else if (d.isExit) {
          link(add(fl.id, { x: d.pos.x, z: d.pos.z - LAYOUT.NAV_IN }), center);
        } else if (Math.abs(d.pos.x - room.rect.x0) < EPS || Math.abs(d.pos.x - room.rect.x1) < EPS) {
          const dirX = rc.x > d.pos.x ? 1 : -1;
          const inn = add(fl.id, { x: d.pos.x + dirX * LAYOUT.NAV_IN, z: d.pos.z });
          link(inn, center);
          const key = `${d.pos.x.toFixed(3)}|${d.pos.z.toFixed(3)}`;
          const arr = sideDoors.get(key) ?? [];
          arr.push({ inn, dirX, pos: d.pos });
          sideDoors.set(key, arr);
        } else {
          const sign = d.pos.z > 0 ? 1 : -1;
          const out = add(fl.id, { x: d.pos.x, z: sign * (WORLD.CORRIDOR_HALF - LAYOUT.NAV_OUT) });
          const inn = add(fl.id, { x: d.pos.x, z: sign * (WORLD.CORRIDOR_HALF + LAYOUT.NAV_IN) });
          link(out, inn); link(inn, center);
          for (const c of nearestCorridor(d.pos.x)) link(out, c);
        }
      }
    }
    const list: StairNodes[] = [];
    for (const s of fl.stairs) {
      const g = stairGeom(s), x = g.cx;
      const outPos = { x, z: g.sg * (WORLD.CORRIDOR_HALF - LAYOUT.NAV_OUT) };
      const out = add(fl.id, outPos);
      const sN = add(fl.id, { x, z: g.zEntryNode });
      link(out, sN);
      const host = fl.rooms.find((r) => outPos.x > r.rect.x0 && outPos.x < r.rect.x1 && outPos.z > r.rect.z0 && outPos.z < r.rect.z1);
      if (host) link(out, centerOf.get(host.id)!);   // 별동 계단: 별동 방 안에서 이어짐
      else for (const c of nearestCorridor(x)) link(out, c);
      const mezz = g.sg < 0 ? mezzOuts.filter((m) => m.x > s.x0 && m.x < s.x1).map((m) => m.node) : [];
      list.push({ g, s: sN, mezz });
    }
    for (const arr of sideDoors.values()) {
      if (arr.length >= 2) { link(arr[0]!.inn, arr[1]!.inn); continue; }
      const e = arr[0]!;
      const st = list.find((q, i) => fl.stairs[i]!.z0 > 0 && Math.abs(fl.stairs[i]!.x0 - e.pos.x) < EPS);
      if (st) {   // 현관 홀 → 같은 칸 안 계단
        const inn2 = add(fl.id, { x: e.pos.x + LAYOUT.NAV_IN, z: e.pos.z });
        link(e.inn, inn2); link(inn2, st.s);
        continue;
      }
      const out = add(fl.id, { x: e.pos.x - e.dirX * LAYOUT.NAV_OUT, z: e.pos.z });   // 서쪽 끝 방 → 복도 문
      link(e.inn, out);
      for (const c of nearestCorridor(e.pos.x)) link(out, c);
    }
    stairsByFloor.set(fl.id, list);
  }

  // 층간 연결(같은 x 계단이 두 층에 다 있을 때): 아래층 S → 올라가는 계단(아래층) → 층참 → 위층의 내려가는 계단(위층) → 위층 S.
  //  층참 L 의 주인 = 반층 방이 붙었으면 아래층, 아니면 위층(월드 stairs.ts 의 stairLink 와 같다). 층이 바뀌는 간선 = 주인이 다른 쪽 계단 노드 ↔ L.
  const byIndex = [...floors].sort((a, b) => FLOOR_INDEX[a.id] - FLOOR_INDEX[b.id]);
  for (let i = 0; i + 1 < byIndex.length; i++) {
    const loF = byIndex[i]!.id, hiF = byIndex[i + 1]!.id;
    const lo = stairsByFloor.get(loF) ?? [], hi = stairsByFloor.get(hiF) ?? [];
    for (const a of lo) {
      const b = hi.find((h) => Math.abs(h.g.cx - a.g.cx) < 1e-6 && h.g.sg === a.g.sg);
      if (!b) continue;
      const up = add(loF, { x: a.g.xUp, z: a.g.zFlightNode });
      const down = add(hiF, { x: b.g.xDown, z: b.g.zFlightNode });
      const land = add(a.mezz.length > 0 ? loF : hiF, { x: a.g.cx, z: a.g.zLandNode });
      link(a.s, up); link(up, land); link(land, down); link(down, b.s);
      for (const m of a.mezz) link(m, land);
    }
  }
  return nav;
}

// ───────────── 생성 진입점 ─────────────

/** 계단 계획: 기본은 xRatio×L(북쪽 줄), alignToRoom 이면 그 방(1층 현관) 중심 x, south 지정이면 남쪽 줄. 서→동 정렬. */
function resolveStairs(def: BuildingDef): StairPlan[] {
  const southIdx = new Set(def.stairs.south ?? []);
  const ex = elevatorX(def);
  return def.stairs.xRatio.map((r, idx): StairPlan => {
    const floors = def.stairs.floors?.[idx] ?? undefined;
    const host = def.stairs.alignToRoom?.[idx] ?? undefined;
    if (host) {   // 그 방(1층 현관) 중심 x에 맞춘다. south 지정이면 방 안 동쪽 끝(남쪽 줄)
      for (const fd of def.floors) {
        const slot = placeSouth(fd, annexWidth(def, fd), WORLD.L, [], elevatorSlot(def, fd, ex)).find((q) => q.def.id === host);
        if (!slot) continue;
        if (southIdx.has(idx)) return { idx, x: slot.x1 - LAYOUT.STAIR_W / 2, south: true, host, floors };
        return { idx, x: (slot.x0 + slot.x1) / 2, south: false, floors };
      }
    }
    return { idx, x: r * WORLD.L, south: southIdx.has(idx), floors };
  }).sort((a, b) => a.x - b.x);
}

/** 반층 방의 계단은 아래층과 바로 위층 모두에 이어져 있어야 한다 */
function checkMezzanines(def: BuildingDef, plans: StairPlan[]): void {
  for (const fd of def.floors) for (const m of fd.mezzanines ?? []) {
    const up = def.floors.find((f) => FLOOR_INDEX[f.id] === FLOOR_INDEX[fd.id] + 1);
    const ok = (f: FloorDef | undefined) => !!f && connectedStairs(f, plans).some((p) => p.idx === m.stairIndex);
    if (!ok(fd) || !ok(up)) throw new Error(`mezzanine ${m.id}: stair ${m.stairIndex} must connect ${fd.id} and the floor above`);
  }
}

export function buildLayout(def: BuildingDef): Layout {
  const plans = resolveStairs(def);
  checkMezzanines(def, plans);
  const ex = elevatorX(def);
  const floors = def.floors.map((f) => buildFloor(def, f, plans, ex));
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

